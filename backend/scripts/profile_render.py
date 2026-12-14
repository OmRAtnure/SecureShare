"""Offline Linux resource probe. Run inside a dedicated cgroup, never as the server."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import os
from pathlib import Path
import resource
import sys
from tempfile import TemporaryFile
from time import monotonic
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(RENDER="true", SECURESHARE_NETWORK="sepolia", MAX_UPLOAD_SIZE_MB="25",
                  CHUNK_SIZE_MB="5", PREVIEW_WORKERS="1", PREVIEW_MEMORY_MB="224",
                  PREVIEW_TIMEOUT_SECONDS="30", PINATA_GATEWAY_URL="https://example.test",
                  PINATA_JWT="fixture", PINATA_GATEWAY_TOKEN="", FILEBASE_BUCKET="fixture",
                  FILEBASE_API_TOKEN="fixture", FILEBASE_RPC_URL="https://rpc.filebase.io",
                  JWT_SECRET_KEY=os.urandom(32).hex(), JWT_ALGORITHM="HS256")

group = Path("/sys/fs/cgroup") / Path("/proc/self/cgroup").read_text().split("::")[-1].strip().lstrip("/")
mib = 1024 * 1024


def cpu():
    return int((group / "cpu.stat").read_text().split()[1]) / 1e6


@contextmanager
def measure(label):
    start, used = monotonic(), cpu()
    yield
    peak = int((group / "memory.peak").read_text()) / mib
    print(f"{label}: {monotonic()-start:.3f}s wall, {cpu()-used:.3f}s CPU, {peak:.1f} MiB cgroup peak so far",
          flush=True)


def main():
    print("limits", (group / "memory.max").read_text().strip(), (group / "cpu.max").read_text().strip())
    with measure("FastAPI imports and startup hash"):
        import httpx
        from fastapi.testclient import TestClient
        from PIL import Image
        from app.main import app
        from app.crypto import primitives as c
        from app.services import preview
        from app.services.security import auth
        from app.services.storage.pinata import Pinata
        from app.services.storage.filebase import Filebase
        from app.database.session import session
        from app.models.tables import User
        from app.core.config import sizes
    with measure("Argon2id hash and verify"):
        assert auth.passwords.verify(auth.passwords.hash("fixture"), "fixture")
    with measure("ML-KEM and ML-DSA"):
        pub, private = c.kem.generate_keypair()
        key, nonce = os.urandom(32), os.urandom(12)
        capsule, box = c.wrap_key(pub, key, b"context")
        assert c.unwrap_key(private, capsule, box, b"context") == key
        pub, private = c.dsa.generate_keypair()
        c.verify_signature(pub, b"manifest", c.dsa.sign(private, b"manifest"))
    size, chunk_size = sizes()
    with TemporaryFile() as source, TemporaryFile() as cipher, TemporaryFile() as out:
        with measure("25 MiB streamed AES-GCM roundtrip"):
            for _ in range(25):
                source.write(os.urandom(mib))
            source.seek(0)
            c.encrypt_stream(source, cipher, key, nonce, b"context", size)
            c.decrypt_stream(cipher, out, key, nonce, b"context")
            source.seek(0)
            for _ in range(25):
                assert source.read(mib) == out.read(mib)

        cid = "bafkrei" + "a" * 52
        cipher.seek(0)
        chunk = cipher.read(chunk_size)

        def transport(request):
            if request.url.path.endswith("/files"):
                return httpx.Response(200, json={"data": {"id": "fixture", "cid": cid}})
            if request.url.path.endswith("/add"):
                return httpx.Response(200, json={"Hash": cid})
            return httpx.Response(200, content=chunk)

        with measure("5 MiB Pinata and Filebase, mock HTTP"), httpx.Client(transport=httpx.MockTransport(transport)) as client:
            for provider in (Pinata(client), Filebase(client)):
                assert provider.upload(chunk, uuid4(), 0)[0] == cid
                assert provider.read(cid, chunk_size) == chunk
        del chunk

    for kind in ("PDF", "PNG"):
        with measure(kind + " watermark"), TemporaryFile() as plain:
            with Image.new("RGB", (1600, 1200), "teal") as image:
                image.save(plain, format=kind)
            plain.seek(0)
            assert preview.render(plain, kind.lower(), 1, "fixture").startswith(b"\x89PNG")
    print("Largest child peak RSS MiB", resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024)

    user = User(id=uuid4(), username="fixture")
    class FixtureDB:
        def get(self, model, key):
            return user if model is User and key == user.id else None

    app.dependency_overrides[session] = FixtureDB
    headers = {"Authorization": "Bearer " + auth.issue(user.id)}
    with measure("8 concurrent JWT requests, fixture database"), TestClient(app) as client:
        with ThreadPoolExecutor(8) as pool:
            statuses = list(pool.map(lambda _: client.get("/api/v1/auth/me", headers=headers).status_code, range(8)))
        assert statuses == [200] * 8
    print((group / "memory.events").read_text())


if __name__ == "__main__":
    main()
