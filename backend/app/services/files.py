from datetime import UTC, datetime
import hashlib
import os
import re
from tempfile import TemporaryFile
from threading import Lock
from uuid import uuid4, uuid5

import httpx
from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError as DBConflict
from web3 import Web3

from app.core.config import sizes
from app.crypto import primitives as c
from app.models.tables import Audit, ChainRecord, Chunk, Envelope, File, Manifest, Permission, User
from app.services.blockchain.registry import ChainError, Registry
from app.services.security.keys import make_envelope, recover, signing_key
from app.services.storage import replication
from app.services.storage.transport import StorageError

writer_lock = Lock()


def one(db, model, **filters):
    return db.scalar(select(model).filter_by(**filters))


def audit(db, user, file, action, outcome):
    db.add(Audit(actor_id=user.id, file_id=file.id if file else None, action=action, outcome=outcome))


def safe_name(name):
    leaf = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    return re.sub(r"[^\w .()-]", "_", leaf)[:120].strip(". ") or "download.bin"


def state(db, file, status):
    file.status = status
    db.commit()


def permission(db, file, user):
    if file.owner_id == user.id:
        return "OWNER"
    grant = one(db, Permission, file_id=file.id, recipient_id=user.id, active=True)
    return grant.permission_level if grant else None


def access(db, file_id, user, *, owner=False, completed=True, lock=False, action="ACCESS"):
    stmt = select(File).where(File.id == file_id)
    if lock:
        stmt = stmt.with_for_update()
    file = db.scalar(stmt)
    level = permission(db, file, user) if file is not None else None
    if level is None or (owner and level != "OWNER"):
        audit(db, user, file, action, "DENIED")
        db.commit()
        raise HTTPException(404, "File unavailable")
    if action == "DOWNLOAD" and level == "VIEW_ONLY":
        audit(db, user, file, action, "DENIED_VIEW_ONLY")
        db.commit()
        raise HTTPException(403, "This grant permits previews only")
    file.effective_permission = level
    if completed and file.status != "COMPLETED":
        raise HTTPException(409, "File is incomplete")
    return file


def store_chunks(db, storage, file, encrypted, chunk_size):
    chunks = []
    while data := encrypted.read(chunk_size):
        index = len(chunks)
        chunks.append(replication.store_chunk(db, storage, file, index, data))
    return chunks


def check_writer(db, registry, *, reserve=False):
    if registry.chain_id != 11155111:
        return
    # Serialize the pending-row check and insertion across old/new processes.
    # The committed SUBMITTING row then fences the RPC call, including after a crash.
    if reserve and not db.scalar(text("SELECT pg_try_advisory_xact_lock(79462104)")):
        raise ChainError("Another registration is being prepared")
    if one(db, ChainRecord, chain_id=registry.chain_id, status="SUBMITTING") is not None:
        raise ChainError("Reconcile outstanding Sepolia registration")


def upload(db, user, name, source, request_id=None):
    limit, chunk_size = sizes()
    fid = uuid5(user.id, str(request_id)) if request_id else uuid4()
    file = File(id=fid, owner_id=user.id, name=safe_name(name), version=1, status="PENDING")
    db.add(file)
    try:
        db.commit()
    except DBConflict:
        db.rollback()
        raise HTTPException(409, {"file_id": str(fid), "reason": "Upload ID already used"}) from None

    failure = "FAILED"
    try:
        state(db, file, "ENCRYPTING")
        dek, nonce = os.urandom(32), os.urandom(12)
        with TemporaryFile() as encrypted:
            file.size, complete_hash = c.encrypt_stream(source, encrypted, dek, nonce,
                                                         c.context("file", fid, 1, user.id), limit)
            env = make_envelope(file, user.keys, dek)
            db.add(env)
            state(db, file, "UPLOADING_TO_IPFS")
            with httpx.Client(timeout=httpx.Timeout(45, connect=8)) as client:
                registry = Registry()
                registry.check()
                check_writer(db, registry)
                failure = "CLEANUP_PENDING"
                chunks = store_chunks(db, client, file, encrypted, chunk_size)
        state(db, file, "SIGNING_MANIFEST")
        document = {
            "format": 1, "file_id": str(fid), "owner_id": str(user.id), "name": file.name,
            "version": file.version, "size": file.size, "suite": c.SUITE, "nonce": nonce.hex(),
            "chunks": chunks, "ciphertext_sha256": complete_hash, "owner_envelope": str(env.id),
            "signing_key": str(user.keys.id), "created_at": datetime.now(UTC).isoformat(),
        }
        data = c.canonical(document)
        commitment = c.digest(data)
        db.add(Manifest(file_id=fid, signing_key_id=user.keys.id, document=document,
                        commitment=commitment, signature=c.dsa.sign(signing_key(user.keys), data)))
        state(db, file, "REGISTERING_BLOCKCHAIN")
        with writer_lock:
            check_writer(db, registry, reserve=True)
            signed = registry.prepare(fid, file.version, commitment)
            record = ChainRecord(file_id=fid, contract=registry.address, chain_id=registry.chain_id,
                                 status="SUBMITTING", tx_hash=Web3.to_hex(signed.hash))
            db.add(record)
            db.commit()
            registry.send(signed)
            # Serialize nonce use through confirmation, even with a lagging RPC mempool.
            record.block_number = registry.receipt(record.tx_hash)
        if not registry.verify(fid, file.version, commitment):
            raise c.IntegrityError("Chain commitment mismatch")
        record.status = "CONFIRMED"
        audit(db, user, file, "UPLOAD", "SUCCESS")
        state(db, file, "COMPLETED")
        return file
    except Exception as exc:
        db.rollback()
        file = db.get(File, fid)
        audit(db, user, file, "UPLOAD", "FAILED")
        state(db, file, failure)
        status = 413 if isinstance(exc, OverflowError) else 503
        raise HTTPException(status, {"file_id": str(fid), "reason": "Upload incomplete"}) from None


def trusted_manifest(db, file, keys, registry):
    row = one(db, Manifest, file_id=file.id)
    record = one(db, ChainRecord, file_id=file.id)
    if not row or not record or row.signing_key_id != keys.id or record.status != "CONFIRMED":
        raise c.IntegrityError("Missing integrity records")
    doc = row.document
    data = c.canonical(doc)
    c.verify_signature(keys.sign_public, data, row.signature)
    expected = {"format": 1, "file_id": str(file.id), "owner_id": str(file.owner_id), "version": file.version,
                "suite": c.SUITE, "signing_key": str(keys.id), "name": file.name, "size": file.size}
    if any(doc.get(key) != value for key, value in expected.items()):
        raise c.IntegrityError("Manifest identity mismatch")
    hashed = c.digest(data)
    if record.chain_id != registry.chain_id or record.contract != registry.address:
        raise c.IntegrityError("File belongs to another registry")
    if hashed != row.commitment or not registry.verify(file.id, file.version, hashed):
        raise c.IntegrityError("Commitment mismatch")
    return doc


def reconstruct(doc, file, storage, target):
    checksum = hashlib.sha256()
    total = 0
    if len(file.chunks) != len(doc["chunks"]):
        raise c.IntegrityError("Incomplete chunk list")
    for index, (item, row) in enumerate(zip(doc["chunks"], file.chunks, strict=True)):
        if (item != {"index": index, "cid": row.cid, "size": row.size, "sha256": row.digest}
                or row.position != index or not 0 < row.size <= 64 * 1048576
                or total + row.size > file.size + 16):
            raise c.IntegrityError("Chunk metadata mismatch")
        data = replication.read_chunk(storage, row, item)
        total += len(data)
        checksum.update(data)
        target.write(data)
    if total != file.size + 16 or checksum.hexdigest() != doc["ciphertext_sha256"]:
        raise c.IntegrityError("Ciphertext digest mismatch")


def verified_copy(db, file, user, action):
    plain = TemporaryFile()
    try:
        owner = db.get(User, file.owner_id)
        doc = trusted_manifest(db, file, owner.keys, Registry())
        with TemporaryFile() as encrypted, httpx.Client(timeout=httpx.Timeout(45, connect=8)) as client:
            reconstruct(doc, file, client, encrypted)
            env = one(db, Envelope, file_id=file.id, recipient_id=user.id)
            if user.id == owner.id and (not env or str(env.id) != doc["owner_envelope"]):
                raise c.IntegrityError("Owner envelope mismatch")
            dek = recover(file, user.keys, env)
            c.decrypt_stream(encrypted, plain, dek, bytes.fromhex(doc["nonce"]),
                             c.context("file", file.id, file.version, file.owner_id))
        file.verification = "VERIFIED"
        # Preview holds the file lock through rendering and audits its own delivery outcome.
        if action != "PREVIEW":
            audit(db, user, file, action, "SUCCESS")
            db.commit()
        return plain
    except Exception as exc:
        plain.close()
        if not isinstance(exc, (StorageError, c.IntegrityError)):
            db.rollback()
        invalid = isinstance(exc, (ValueError, KeyError, TypeError))
        file.verification = "FAILED" if invalid else "UNAVAILABLE"
        audit(db, user, file, action, file.verification)
        db.commit()
        raise HTTPException(409 if invalid else 503, "File verification did not complete") from None
