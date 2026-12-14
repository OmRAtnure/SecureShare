"""FastAPI file workflows with isolated fixtures and an opt-in hosted integration test."""
import base64
import os
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.crypto import primitives as c
from app.core.config import NETWORK
from app.database.session import session
from app.main import app
from app.models.tables import Audit, ChainRecord, Chunk, Envelope, File, Manifest, Permission, User
from app.services import files
from app.services.storage import replication, cleanup
from app.services.storage.filebase import Filebase
from app.services.storage.pinata import Pinata
from app.services.blockchain.registry import Registry
from app.services.storage.pinata import StorageError


class Rows:
    """Minimal object store for exercising API orchestration without hosted credentials."""
    def __init__(self):
        self.rows = []
        self.states = []

    def one(self, model, **filters):
        return next((r for r in self.rows if isinstance(r, model) and all(
            getattr(r, k) == v for k, v in filters.items())), None)

    def get(self, model, key):
        return self.one(model, id=key)

    def scalar(self, stmt):
        if str(stmt) == "SELECT pg_try_advisory_xact_lock(79462104)":
            return True
        # Only the access() primary key query goes through this path.
        params = stmt.compile().params
        assert stmt.column_descriptions[0]["entity"] is File and len(params) == 1
        return self.get(File, next(iter(params.values())))

    def add(self, row):
        if isinstance(row, File) and self.get(File, row.id):
            self.duplicate = True
            return
        row.id = row.id or uuid4()
        row.created_at = datetime.now(UTC)
        if isinstance(row, File):
            row.verification = "UNCHECKED"
            row.size = 0
        if isinstance(row, Chunk):
            self.get(File, row.file_id).chunks.append(row)
        self.rows.append(row)

    def delete(self, row):
        self.rows.remove(row)

    def execute(self, statement):
        pass

    def flush(self):
        pass

    def rollback(self):
        pass

    def commit(self):
        if getattr(self, "duplicate", False):
            self.duplicate = False
            raise IntegrityError(None, None, Exception())
        self.states.extend(r.status for r in self.rows if isinstance(r, File))


class Pins:
    def __init__(self):
        self.data = {}
        self.fail_index = None

    def upload(self, data, file_id, index):
        if index == self.fail_index:
            raise StorageError("simulated pin failure")
        cid = c.digest(data)
        self.data[cid] = data
        return cid, str(uuid4())

    def confirm(self, cid, object_id):
        assert cid in self.data

    def read(self, cid, size):
        return self.data[cid]


class SimulatedRegistry:
    address = "test-registry"
    chain_id = 31337

    def __init__(self):
        self.commitments = {}

    def check(self):
        pass

    def prepare(self, fid, version, digest):
        return SimpleNamespace(hash=os.urandom(32), payload=(fid, version, digest))

    def send(self, signed):
        fid, version, digest = signed.payload
        self.commitments[fid, version] = digest

    def receipt(self, tx_hash):
        return 123

    def verify(self, fid, version, digest):
        return self.commitments.get((fid, version)) == digest


def account(client):
    username = uuid4().hex
    password = uuid4().hex
    reg = client.post("/api/v1/auth/register", json={"username": username, "password": password})
    assert reg.status_code == 201, reg.status_code
    form = {"username": username, "password": password}
    assert client.post("/api/v1/auth/login", data={**form, "password": "wrong"}).status_code == 401
    login = client.post("/api/v1/auth/login", data=form)
    assert login.status_code == 200
    auth = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert client.get("/api/v1/auth/me", headers=auth).json() == reg.json()
    return reg.json()["id"], auth


@pytest.fixture
def harness(monkeypatch):
    db, pins, chain = Rows(), Pins(), SimulatedRegistry()
    monkeypatch.setenv("KEY_PROTECTION_KEY", base64.b64encode(os.urandom(32)).decode())
    monkeypatch.setenv("JWT_SECRET_KEY", os.urandom(32).hex())
    monkeypatch.setenv("CHUNK_SIZE_MB", "1")
    alternate = Pins()
    monkeypatch.setitem(replication.PROVIDERS, "pinata", lambda client: pins)
    monkeypatch.setitem(replication.PROVIDERS, "filebase", lambda client: alternate)
    monkeypatch.setattr(files, "Registry", lambda: chain)
    monkeypatch.setattr(files, "one", lambda db, model, **kw: db.one(model, **kw))
    app.dependency_overrides[session] = lambda: db
    try:
        with TestClient(app) as client:
            yield client, db, pins, chain
    finally:
        app.dependency_overrides.clear()


def roundtrip(client):
    _, owner = account(client)
    recipient, guest = account(client)
    data = b"BE file verification\x00" * 60000
    upload_id = {"Idempotency-Key": str(uuid4()), **owner}
    params = {"file": ("../sample.bin", data, "application/octet-stream")}
    response = client.post("/api/v1/files/upload", files=params, headers=upload_id)
    assert response.status_code == 201, response.text
    result = response.json()
    assert result["status"] == "COMPLETED" and result["size"] == len(data) and result["name"] == "sample.bin"
    path = "/api/v1/files/" + result["id"]
    assert client.post("/api/v1/files/upload", files=params, headers=upload_id).status_code == 409
    assert client.get(path + "/download", headers=guest).status_code == 404
    assert client.get(path + "/deletion-preview", headers=guest).status_code == 404
    assert client.delete(path, params={"confirm": result["id"]}, headers=guest).status_code == 404
    assert client.post(path + "/share", json={"recipient_id": recipient}, headers=guest).status_code == 404
    assert client.get(path + "/download", headers=owner).content == data
    assert client.post(path + "/share", json={"recipient_id": recipient}, headers=owner).status_code == 200
    assert client.get(path + "/download", headers=guest).content == data
    assert client.post(path + "/verify", headers=guest).json() == {"verification": "VERIFIED"}
    assert client.get(path + "/integrity", headers=guest).json()["block"] >= 1
    assert client.delete(path + "/share/" + recipient, headers=owner).status_code == 204
    assert client.get(path + "/download", headers=guest).status_code == 404
    return path, owner, data


def test_mocked_http_workflow_and_tamper(harness):
    client, db, pins, chain = harness
    path, owner, data = roundtrip(client)
    file = db.one(File)
    assert len(file.chunks) == 2 and len(pins.data) == 2
    assert all(data[:256] not in ciphertext for ciphertext in pins.data.values())
    assert any(isinstance(r, Audit) and r.action == "DOWNLOAD" and r.outcome == "DENIED" for r in db.rows)
    assert db.one(Permission).active is False and len([r for r in db.rows if isinstance(r, Envelope)]) == 1
    doc = db.one(Manifest).document
    doc["version"] += 1
    assert client.get(path + "/download", headers=owner).status_code == 409
    doc["version"] -= 1
    chain.commitments[file.id, 1] = "0" * 64
    assert client.get(path + "/download", headers=owner).status_code == 409
    chain.commitments[file.id, 1] = db.one(Manifest).commitment
    cid = file.chunks[1].cid
    raw = bytearray(pins.data[cid])
    raw[-1] ^= 1
    pins.data[cid] = bytes(raw)
    assert client.get(path + "/download", headers=owner).content == data
    replication.provider("filebase", None).data[cid] = bytes(raw)
    response = client.get(path + "/download", headers=owner)
    assert response.status_code == 409 and data[:256] not in response.content
    assert db.one(File).verification == "FAILED"


def test_mocked_partial_pin_failure(harness):
    client, db, pins, chain = harness
    _, owner = account(client)
    pins.fail_index = 1
    r = client.post("/api/v1/files/upload", files={"file": ("partial", os.urandom(1048577))}, headers=owner)
    assert r.status_code == 503
    assert len(pins.data) == 1 and len(db.one(File).chunks) == 2
    assert db.one(File).status == "CLEANUP_PENDING" and "COMPLETED" not in db.states
    assert db.one(ChainRecord) is None


def test_preview_permission_lifecycle(harness):
    client, db, pins, chain = harness
    _, owner = account(client)
    recipient, guest = account(client)
    data = b"private report\n"
    result = client.post("/api/v1/files/upload", files={"file": ("report.txt", data)}, headers=owner)
    owner_name = client.get("/api/v1/auth/me", headers=owner).json()["username"]
    assert result.json()["owner_username"] == owner_name
    assert result.json()["effective_permission"] == "OWNER"
    base = "/api/v1/files/" + result.json()["id"]
    def get(path, who=guest):
        return client.get(base + path, headers=who)
    def share(level):
        return client.post(base + "/share", json={"recipient_id": recipient, "permission_level": level}, headers=owner)
    def change(level, who=owner):
        return client.patch(base + "/share/" + recipient, json={"permission_level": level}, headers=who)

    assert get("/preview", {}).status_code == 401
    assert get("/preview").status_code == get("/preview/1").status_code == 404
    assert get("/preview/1", owner).headers["content-type"] == "image/png"
    assert get("/download", owner).content == data
    assert share("invalid").status_code == 422
    grant = share("VIEW_ONLY").json()
    assert grant["recipient_username"] == client.get("/api/v1/auth/me", headers=guest).json()["username"]
    assert grant["recipient_id"] == recipient and grant["active"]
    detail = get("").json()
    assert detail["effective_permission"] == "VIEW_ONLY"
    assert detail["owner_username"] == get("", owner).json()["owner_username"] == owner_name
    assert set(detail) == {"id", "owner_id", "owner_username", "name", "version", "size", "status",
                           "verification", "created_at", "effective_permission"}
    assert get("/download").status_code == 403
    assert get("/preview").json()["pages"] == 1
    page = get("/preview/1")
    assert page.content.startswith(b"\x89PNG") and page.headers["cache-control"] == "no-store"
    assert get("/preview/2").status_code == 404 and get("/preview/0").status_code == 422
    assert get("/replicas").status_code == 404 and get("/permissions").status_code == 404
    assert get("/integrity").status_code == 200
    assert client.post(base + "/verify", headers=guest).status_code == 200
    assert change("VIEW_DOWNLOAD", guest).status_code == 404
    assert share("VIEW_DOWNLOAD").status_code == 409
    def crypto_snapshot():
        return ([(e.id, e.capsule, e.wrapped) for e in db.rows if isinstance(e, Envelope)],
                dict(pins.data), dict(chain.commitments), db.one(Manifest).signature)
    before = crypto_snapshot()
    assert change("other").status_code == 422
    assert change("VIEW_DOWNLOAD").json()["permission_level"] == "VIEW_DOWNLOAD"
    assert get("/download").content == data and get("/preview/1").status_code == 200
    assert change("VIEW_ONLY").json()["permission_level"] == "VIEW_ONLY"
    assert get("/download").status_code == 403 and crypto_snapshot() == before
    assert client.delete(base + "/share/" + recipient, headers=owner).status_code == 204
    assert len(crypto_snapshot()[0]) == 1
    assert all(get(p).status_code == 404 for p in ("", "/preview", "/preview/1", "/download", "/integrity"))
    assert change("VIEW_DOWNLOAD").status_code == 404
    assert share("VIEW_ONLY").json()["active"] and get("/preview/1").status_code == 200
    assert crypto_snapshot()[0][-1][0] != before[0][-1][0]
    manifest = db.one(Manifest)
    manifest.signature = b"invalid"
    assert get("/preview/1").status_code == 409
    manifest.signature = before[-1]
    cid = db.one(Chunk).cid
    for provider in ("pinata", "filebase"):
        replication.provider(provider, None).data[cid] = b"wrong"
    assert get("/preview/1").status_code == 409
    assert any(r.action == "PREVIEW" and r.outcome == "RENDER_FAILED" for r in db.rows if isinstance(r, Audit))
    assert client.get("/api/v1/files/" + str(db.one(File).id) + "/download", headers=owner).status_code == 409


@pytest.mark.parametrize(("name", "content", "status"), [
    ("archive.zip", b"unrendered", 415), ("broken.pdf", b"document fixture", 422),
    ("large.txt", b"x" * (128 * 1024 + 1), 413),
])
def test_unavailable_preview_preserves_original(harness, name, content, status):
    client, db, _, _ = harness
    _, owner = account(client)
    response = client.post("/api/v1/files/upload", files={"file": (name, content)}, headers=owner)
    assert response.status_code == 201
    base = "/api/v1/files/" + response.json()["id"]
    assert client.get(base + "/preview", headers=owner).status_code == status
    assert client.get(base + "/preview/1", headers=owner).status_code == status
    if status == 422:
        assert db.one(File).verification == "VERIFIED"
        assert any(row.action == "PREVIEW" and row.outcome == "RENDER_FAILED"
                   for row in db.rows if isinstance(row, Audit))
    assert client.get(base + "/download", headers=owner).content == content


def test_record_network_isolation(harness, monkeypatch):
    client, db, _, chain = harness
    _, owner = account(client)
    result = client.post("/api/v1/files/upload", files={"file": ("x", b"test")}, headers=owner)
    assert result.status_code == 201
    record = db.one(ChainRecord)
    original = (record.chain_id, record.contract, record.tx_hash, record.block_number)
    verify = Mock(return_value=True)
    monkeypatch.setattr(chain, "verify", verify)
    monkeypatch.setattr(chain, "chain_id", 11155111)
    path = "/api/v1/files/" + result.json()["id"]
    assert client.get(path + "/download", headers=owner).status_code == 409
    verify.assert_not_called()
    assert (record.chain_id, record.contract, record.tx_hash, record.block_number) == original
    result = client.post("/api/v1/files/upload", files={"file": ("y", b"test")}, headers=owner)
    assert result.status_code == 201
    assert client.get("/api/v1/files/" + result.json()["id"] + "/integrity", headers=owner).json()["chain_id"] == 11155111


def test_sepolia_restart_preserves_uncertain_hash_and_blocks_new_writes(harness, monkeypatch):
    client, db, pins, chain = harness
    _, owner = account(client)
    monkeypatch.setattr(chain, "chain_id", 11155111)
    monkeypatch.setattr(chain, "receipt", Mock(side_effect=TimeoutError()))
    def attempt():
        return client.post("/api/v1/files/upload", files={"file": ("x", b"pending")}, headers=owner)
    assert attempt().status_code == 503
    original = db.one(ChainRecord).tx_hash
    new_process = SimulatedRegistry()
    new_process.chain_id = 11155111
    monkeypatch.setattr(files, "Registry", lambda: new_process)
    assert attempt().status_code == 503
    assert not new_process.commitments and len(pins.data) == 1
    assert [r.tx_hash for r in db.rows if isinstance(r, ChainRecord)] == [original]


@pytest.mark.parametrize("failure", ["timeout", "revert", "readback"])
def test_mocked_unconfirmed_transaction(harness, monkeypatch, failure):
    client, db, _, chain = harness
    _, owner = account(client)

    if failure == "readback":
        monkeypatch.setattr(chain, "verify", lambda *args: False)
    else:
        error = TimeoutError() if failure == "timeout" else RuntimeError("reverted")
        monkeypatch.setattr(chain, "receipt", Mock(side_effect=error))
    send = Mock(wraps=chain.send)
    monkeypatch.setattr(chain, "send", send)
    headers = {**owner, "Idempotency-Key": str(uuid4())}
    def attempt():
        return client.post("/api/v1/files/upload", files={"file": ("x", b"test")}, headers=headers)
    r = attempt()
    assert r.status_code == 503 and db.one(ChainRecord).status == "SUBMITTING"
    assert attempt().status_code == 409
    send.assert_called_once()
    assert db.one(File).status == "CLEANUP_PENDING"
    assert "COMPLETED" not in db.states


@pytest.mark.chain
@pytest.mark.skipif(NETWORK != "hardhat", reason="local test must never broadcast to Sepolia")
@pytest.mark.skipif(os.getenv("RUN_LOCAL_CHAIN") != "1", reason="set RUN_LOCAL_CHAIN=1 for live local RPC")
def test_http_workflow_with_real_web3_and_mocked_neon_pinata(harness, monkeypatch):
    client, db, _, _ = harness
    monkeypatch.setattr(files, "Registry", Registry)
    roundtrip(client)
    record = db.one(ChainRecord)
    assert Registry().receipt(record.tx_hash) == record.block_number


@pytest.mark.live
@pytest.mark.skipif(NETWORK != "hardhat", reason="local test must never broadcast to Sepolia")
@pytest.mark.skipif(os.getenv("RUN_LIVE") != "1", reason="set RUN_LIVE=1 with disposable Neon and Pinata credentials")
def test_live_neon_pinata_and_hardhat(monkeypatch):
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import inspect, select
    from sqlalchemy.orm import Session
    from app.core.config import BACKEND
    from app.database.session import engine
    from app.models.tables import Base
    from uuid import UUID

    # Exercise ordering across a chunk boundary even with the default 5 MiB configuration.
    monkeypatch.setenv("CHUNK_SIZE_MB", "1")
    cfg = Config(str(BACKEND / "alembic.ini"))
    command.upgrade(cfg, "head")
    command.check(cfg)
    assert set(Base.metadata.tables) <= set(inspect(engine()).get_table_names())
    with TestClient(app) as client:
        assert client.get("/ready").status_code == 200
        path, owner, data = roundtrip(client)
        fid = UUID(path.rsplit("/", 1)[1])
        with Session(engine()) as db:
            chunks = db.scalars(select(Chunk).where(Chunk.file_id == fid).order_by(Chunk.position)).all()
            assert [row.position for row in chunks] == [0, 1]
            assert [row.size for row in chunks] == [1048576, len(data) + 16 - 1048576]
            assert len({row.cid for row in chunks}) == 2 and all(row.pin_id for row in chunks)
            manifest = db.scalars(select(Manifest).where(Manifest.file_id == fid)).one()
            assert [entry["cid"] for entry in manifest.document["chunks"]] == [row.cid for row in chunks]
            assert c.digest(c.canonical(manifest.document)) == manifest.commitment
            # Change only the signature. The original document and its anchored hash still match.
            signature = manifest.signature
            try:
                manifest.signature = bytes([signature[0] ^ 1]) + signature[1:]
                db.commit()
                denied = client.get(path + "/download", headers=owner)
                assert denied.status_code == 409 and data[:256] not in denied.content
            finally:
                manifest.signature = signature
                db.commit()
            record = db.scalars(select(ChainRecord).where(ChainRecord.file_id == fid)).one()
            assert record.status == "CONFIRMED" and Registry().receipt(record.tx_hash) == record.block_number
            grant = db.scalars(select(Permission).where(Permission.file_id == fid)).one()
            assert not grant.active
            remaining = db.scalars(select(Envelope).where(Envelope.file_id == fid)).one()
            assert remaining.recipient_id == db.get(File, fid).owner_id
            chunk = chunks[0]
            original = chunk.digest
            try:
                chunk.digest = "0" * 64
                db.commit()
                assert client.get(path + "/download", headers=owner).status_code == 409
            finally:
                chunk.digest = original
                db.commit()
        assert client.post(path + "/verify", headers=owner).status_code == 200
        assert client.get("/api/v1/audit", headers=owner).status_code == 200
        health = client.get(path + "/replicas", headers=owner).json()
        assert health["fully_replicated_at_last_check"] and health["confirmed_replicas"] == 4
        import httpx
        from collections import Counter
        cid_matches = 0
        with Session(engine()) as db, httpx.Client(timeout=45) as net:
            for chunk in db.scalars(select(Chunk).where(Chunk.file_id == fid)):
                assert {r.provider for r in chunk.replicas} == {"pinata", "filebase"}
                cid_matches += len({r.cid for r in chunk.replicas}) == 1
                for r in chunk.replicas:
                    remote = replication.provider(r.provider, net)
                    remote.confirm(r.cid, r.object_id)
                    ciphertext = remote.read(r.cid, chunk.size)
                    assert c.digest(ciphertext) == chunk.digest
        print(f"Live CID agreement: {cid_matches}/2 chunks")
        for unavailable, available in ((Pinata, Filebase), (Filebase, Pinata)):
            counts = Counter()
            real_read = available.read
            def offline(self, cid, size):
                counts["unavailable"] += 1
                raise StorageError("NETWORK")
            def counted(self, cid, size):
                counts["available"] += 1
                return real_read(self, cid, size)
            with monkeypatch.context() as patch:
                patch.setattr(unavailable, "read", offline)
                patch.setattr(available, "read", counted)
                download = client.get(path + "/download", headers=owner)
                assert download.status_code == 200 and c.digest(download.content) == c.digest(data)
                assert counts["available"] == 2
                assert counts["unavailable"] == (2 if unavailable is Pinata else 0)
        preview = client.get(path + "/deletion-preview", headers=owner)
        assert preview.status_code == 200 and len(preview.json()["replicas"]) == 4
        assert client.delete(path, params={"confirm": str(uuid4())}, headers=owner).status_code == 409
        removed = client.delete(path, params={"confirm": str(fid)}, headers=owner)
        assert removed.status_code == 200 and removed.json()["status"] == "DELETED"
        assert client.get(path + "/download", headers=owner).status_code == 409
