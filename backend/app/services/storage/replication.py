from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import text

from app.core.config import ConfigurationError
from app.crypto import primitives as crypto
from app.models.tables import Chunk, Replica
from app.services.storage.filebase import Filebase
from app.services.storage.pinata import Pinata
from app.services.storage.transport import StorageError

PROVIDERS = {"pinata": Pinata, "filebase": Filebase}


def provider(name, client):
    try:
        return PROVIDERS[name](client)
    except ConfigurationError:
        raise StorageError("CONFIGURATION") from None


def store_chunk(db, client, file, index, data):
    chunk = Chunk(id=uuid4(), file_id=file.id, position=index, size=len(data), digest=crypto.digest(data))
    chunk.replicas = [Replica(id=uuid4(), provider=name, status="PENDING") for name in PROVIDERS]
    db.add(chunk)
    db.commit()
    for replica in chunk.replicas:
        replica.status = "WRITING"
        db.commit()
        try:
            remote = provider(replica.provider, client)
            db.execute(text("SELECT pg_advisory_xact_lock_shared(79462103)"))
            replica.cid, replica.object_id = remote.upload(data, file.id, index)
            if replica.provider == "pinata":
                chunk.cid, chunk.pin_id = replica.cid, replica.object_id
            replica.status = "STORED"
            db.commit()
            remote.confirm(replica.cid, replica.object_id)
            replica.status = "PINNED"
            replica.verified_at = datetime.now(UTC)
        except StorageError as exc:
            replica.error = exc.code
            if replica.object_id:
                replica.status = "UNCONFIRMED"
            elif exc.code in ("CONFIGURATION", "HTTP_400", "HTTP_401", "HTTP_403", "HTTP_413", "HTTP_429"):
                replica.status = "REJECTED"
            else:
                replica.status = "UNKNOWN"
        db.commit()
    if any(r.status != "PINNED" for r in chunk.replicas):
        raise StorageError("REPLICATION_INCOMPLETE")
    return {"index": index, "cid": chunk.cid, "sha256": chunk.digest, "size": chunk.size}


def read_chunk(client, chunk, item):
    damaged = False
    by_name = {r.provider: r for r in chunk.replicas}
    for name in PROVIDERS:
        r = by_name.get(name)
        if not r or not r.cid or r.status in ("REMOVED", "REFERENCE_RELEASED"):
            continue
        try:
            if name == "pinata" and r.cid != item["cid"]:
                raise StorageError("CID_MISMATCH")
            data = provider(name, client).read(r.cid, item["size"])
            if len(data) != item["size"] or crypto.digest(data) != item["sha256"]:
                raise StorageError("DIGEST_MISMATCH")
            r.error = None
            return data
        except StorageError as exc:
            r.error = exc.code
            damaged |= exc.code in ("DIGEST_MISMATCH", "CID_MISMATCH", "INVALID_SIZE")
    if damaged:
        raise crypto.IntegrityError("No intact replica")
    raise StorageError("NO_AVAILABLE_REPLICA")


def inspect_file(file):
    result = []
    for chunk in file.chunks:
        entries = [{"provider": r.provider, "cid": r.cid, "status": r.status, "error": r.error,
                    "verified_at": r.verified_at} for r in chunk.replicas]
        result.append({"index": chunk.position, "replicas": entries})
    confirmed = sum(r.status == "PINNED" and r.error is None for c in file.chunks for r in c.replicas)
    return {"file_status": file.status, "target_per_chunk": 2, "confirmed_replicas": confirmed,
            "fully_replicated_at_last_check": bool(result) and file.status == "COMPLETED"
                                              and confirmed == 2 * len(result), "chunks": result}
