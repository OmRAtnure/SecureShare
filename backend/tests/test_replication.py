from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest

from app.core.config import ConfigurationError
from app.crypto import primitives as crypto
from app.services.storage import cleanup, replication
from app.services.storage.filebase import Filebase
from app.services.storage.transport import StorageError
from test_workflows import Rows, Pins
from app.models.tables import File


@pytest.fixture
def rpc(monkeypatch):
    monkeypatch.setenv("FILEBASE_API_TOKEN", "fixture")
    monkeypatch.setenv("FILEBASE_RPC_URL", "https://rpc.filebase.io")
    monkeypatch.setenv("FILEBASE_BUCKET", "test")


@pytest.mark.parametrize("status,count", [(401,1),(403,1),(429,2),(503,2)])
def test_filebase_http_failures(rpc, status, count):
    calls = []
    def respond(req):
        assert req.headers["Authorization"] == "Bearer fixture"
        calls.append(req.url.path)
        return httpx.Response(status)
    with httpx.Client(transport=httpx.MockTransport(respond)) as net:
        remote = Filebase(net)
        with pytest.raises(StorageError, match=f"HTTP_{status}"):
            remote.health()
        assert len(calls) == count
        with pytest.raises(StorageError):
            remote.upload(b"encrypted fixture", uuid4(), 0)
        assert calls.count("/api/v0/add") == 1


def test_no_token_sent_to_custom_origin(rpc, monkeypatch):
    monkeypatch.setenv("FILEBASE_RPC_URL", "https://example.invalid")
    with pytest.raises(ConfigurationError):
        Filebase(None)


@pytest.mark.parametrize("bad", [("pinata",), ("filebase",), ("pinata","filebase")])
def test_partial_upload_and_cleanup(monkeypatch, bad):
    db = Rows()
    file = File(id=uuid4())
    db.add(file)
    stores = {name: Pins() for name in replication.PROVIDERS}
    for name, remote in stores.items():
        monkeypatch.setitem(replication.PROVIDERS, name, lambda client, store=remote: store)
        if name in bad:
            def deny(*args):
                raise StorageError("HTTP_403")
            remote.upload = deny
        remote.remove = lambda cid, oid, store=remote: store.data.pop(cid)
    with pytest.raises(StorageError, match="REPLICATION_INCOMPLETE"):
        replication.store_chunk(db, None, file, 0, b"ciphertext")
    monkeypatch.setattr(cleanup,"referenced",lambda db, r: False)
    for r in file.chunks[0].replicas:
        assert r.status == ("REJECTED" if r.provider in bad else "PINNED")
        assert cleanup.release(db, None, r)
        assert r.status == "REMOVED"
    assert all(not remote.data for remote in stores.values())


def test_release_shared_unknown_and_retry(monkeypatch):
    r = SimpleNamespace(provider="filebase", cid="fixture", object_id="fixture", status="PINNED", error=None)
    monkeypatch.setattr(cleanup,"referenced",lambda db, row: True)
    assert cleanup.release(Rows(), None, r) and r.status == "REFERENCE_RELEASED"
    r.status = "PINNED"
    monkeypatch.setattr(cleanup,"referenced",lambda db, row: False)
    class Remote:
        def remove(self, cid, object_id):
            raise StorageError("HTTP_403")
    monkeypatch.setattr(cleanup,"provider",lambda *args: Remote())
    assert not cleanup.release(Rows(), None, r) and r.status == "DELETE_PENDING"
    r.object_id = None
    assert not cleanup.release(Rows(), None, r) and r.error == "RECONCILE_UNKNOWN_WRITE"


def test_filebase_retry_after_unpin_lost_response(rpc):
    cid = "b" + "a" * 58
    def absent(req):
        assert req.url.path.endswith("/pin/ls")
        return httpx.Response(400, json={"Message": "path is not pinned"})
    with httpx.Client(transport=httpx.MockTransport(absent)) as net:
        Filebase(net).remove(cid, cid)
    with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(400, json={"Message": "other error"}))) as net:
        with pytest.raises(StorageError, match="HTTP_400"):
            Filebase(net).remove(cid, cid)


def test_malformed_pin_listing_cannot_confirm_deletion(rpc):
    cid = "b" + "a" * 58
    with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(200, json={}))) as net:
        with pytest.raises(StorageError, match="INVALID_RESPONSE"):
            Filebase(net).remove(cid, cid)


def test_filebase_preserves_additional_bucket_alias(rpc):
    cid = "b" + "a" * 58
    def respond(req):
        if req.url.path.endswith("pin/ls"):
            return httpx.Response(200, json={"Keys": {cid: {"Type": "recursive"}}})
        assert req.url.path.endswith("files/ls")
        return httpx.Response(200, json={"Entries": [{"Hash": cid}, {"Hash": cid}]})
    with httpx.Client(transport=httpx.MockTransport(respond)) as net:
        with pytest.raises(StorageError, match="SHARED_BUCKET_OBJECT"):
            Filebase(net).remove(cid, cid)


def test_legacy_read_needs_only_pinata(monkeypatch):
    data = b"legacy ciphertext"
    remote = Pins()
    remote.data["old"] = data
    monkeypatch.setitem(replication.PROVIDERS, "pinata", lambda client: remote)
    r = SimpleNamespace(provider="pinata", cid="old", status="LEGACY", error=None)
    assert replication.read_chunk(None, SimpleNamespace(replicas=[r]),
                                  {"cid":"old", "sha256":crypto.digest(data), "size":len(data)}) == data


def test_independent_cids_and_no_content_substitution(monkeypatch):
    data = b"the same encrypted bytes"
    alternate = Pins()
    alternate.data["alternate-cid"] = data
    class Unavailable:
        def read(self, cid, size):
            raise StorageError("NETWORK")
    monkeypatch.setitem(replication.PROVIDERS, "pinata", lambda client: Unavailable())
    monkeypatch.setitem(replication.PROVIDERS, "filebase", lambda client: alternate)
    chunk = SimpleNamespace(replicas=[
        SimpleNamespace(provider="pinata", cid="original-cid", status="PINNED"),
        SimpleNamespace(provider="filebase", cid="alternate-cid", status="PINNED")])
    signed = {"cid":"original-cid", "size":len(data), "sha256":crypto.digest(data)}
    assert replication.read_chunk(None, chunk, signed) == data
    alternate.data["alternate-cid"] = b"X" * len(data)
    with pytest.raises(crypto.IntegrityError):
        replication.read_chunk(None, chunk, signed)


def test_neither_replica_available(monkeypatch):
    class Missing:
        def read(self, cid, size):
            raise StorageError("NETWORK")
    monkeypatch.setattr(replication,"provider",lambda name, client: Missing())
    rows = [SimpleNamespace(provider=name, cid="id", status="PINNED") for name in replication.PROVIDERS]
    with pytest.raises(StorageError, match="NO_AVAILABLE_REPLICA"):
        replication.read_chunk(None, SimpleNamespace(replicas=rows),
                               {"cid":"id","sha256":crypto.digest(b"x"),"size":1})
    assert all(r.error == "NETWORK" for r in rows)
