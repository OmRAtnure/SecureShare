"""Offline deployment guard tests. No live accounts, blockchain or storage writes."""
import os
import subprocess
import sys
from threading import Event, Thread
from unittest.mock import Mock

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app.core import config
from app.core.demo import DemoLimits
from app.services import files
from app.services.blockchain.registry import ChainError


@pytest.mark.parametrize("origin", ["*", "https://*.example.org", "http://public.example",
                                     "https://user@example.org", "https://example.org/",
                                     "https://example.org:99999", "https://example.org/path"])
def test_invalid_origin(monkeypatch, origin):
    monkeypatch.setenv("FRONTEND_ORIGINS", origin)
    with pytest.raises(config.ConfigurationError):
        config.frontend_origins()


def test_hosted_startup_without_profile_and_cors():
    # Do not pass any credentials from the developer process into the child.
    env = {k: os.environ[k] for k in ("SYSTEMROOT", "WINDIR", "TEMP", "TMP", "PATH", "HOME") if k in os.environ}
    env.update(RENDER="true", SECURESHARE_NETWORK="sepolia",
               FRONTEND_ORIGINS="https://ui.example, http://localhost:5173")
    script = """
import os
from fastapi.testclient import TestClient
from app.main import app
from app.core.config import sizes
assert sizes() == (25 * 1048576, 5 * 1048576)
assert not os.environ.get("BLOCKCHAIN_PRIVATE_KEY")
with TestClient(app) as c:
    assert c.get('/health').status_code == 200
    assert c.get('/ready').status_code == 503
    for path in ['/api/v1/auth/register','/api/v1/files/upload']:
        assert c.post(path).status_code == 403
    for origin, status in [('https://ui.example',200),('http://localhost:5173',200),('https://other.example',400)]:
        r=c.options('/api/v1/files/upload',headers={'Origin':origin,'Access-Control-Request-Method':'POST',
          'Access-Control-Request-Headers':'authorization,content-type,idempotency-key'})
        assert r.status_code == status
        assert r.headers.get('access-control-allow-origin') == (origin if status==200 else None)
    assert 'access-control-allow-origin' not in c.get('/health').headers
    assert c.get('/health',headers={'Origin':'https://ui.example'}).headers['access-control-allow-origin']=='https://ui.example'
"""
    subprocess.run([sys.executable, "-c", script], env=env, cwd=config.BACKEND, check=True, timeout=90)


def test_rate_limit_and_health(monkeypatch):
    demo = FastAPI()
    demo.add_middleware(DemoLimits)
    monkeypatch.setenv("REGISTRATION_ENABLED", "true")
    with TestClient(demo) as client:
        for path, count in [("/api/v1/auth/login", 12), ("/api/v1/auth/register", 4),
                            ("/api/v1/files/f/preview/1", 30)]:
            for _ in range(count):
                assert client.get(path).status_code == 404
            limited = client.get(path)
            assert limited.status_code == 429 and int(limited.headers["retry-after"]) > 0
        assert client.get("/health").status_code == 404


def test_admission_is_held_during_upload(monkeypatch):
    monkeypatch.setenv("UPLOADS_ENABLED", "true")
    started, finish = Event(), Event()
    demo = FastAPI()
    demo.add_middleware(DemoLimits)

    @demo.post("/api/v1/files/upload")
    def upload():
        started.set()
        finish.wait(10)

    with TestClient(demo) as client:
        thread = Thread(target=client.post, args=("/api/v1/files/upload",))
        thread.start()
        try:
            assert started.wait(5)
            assert client.post("/api/v1/files/upload").status_code == 429
            assert client.get("/api/v1/files/f/preview/1").status_code == 429
            assert client.post("/api/v1/auth/login").status_code == 429
        finally:
            finish.set()
            thread.join()
        assert client.post("/api/v1/files/upload").status_code == 200


def test_competing_registration_does_not_sign():
    db, registry = Mock(), Mock(chain_id=11155111)
    db.scalar.return_value = False
    with pytest.raises(ChainError, match="another|Another"):
        files.check_writer(db, registry, reserve=True)
    registry.prepare.assert_not_called()
