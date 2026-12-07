import os
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core import config
from app.database.session import session
from app.main import app
from app.services import files
from app.services.security import auth


def test_health_swagger_and_credential_redaction():
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "alive"}
        assert client.get("/docs").status_code == 200
        assert "/api/v1/files/{file_id}/download" in client.get("/openapi.json").json()["paths"]
        app.dependency_overrides[session] = lambda: MagicMock()
        try:
            response = client.post("/api/v1/auth/register", json={"username": ".", "password": "sensitive"})
            assert response.status_code == 422 and "sensitive" not in response.text
            assert client.get("/api/v1/files").status_code == 401
            assert client.post("/api/v1/files/upload", headers={"Content-Length": str(2**31)}).status_code == 413
        finally:
            app.dependency_overrides.clear()


@pytest.mark.parametrize("url", ["", "sqlite:///test.db", "postgresql://user:pw@localhost/db",
                                 "postgresql://user:pw@example.neon.tech/db?sslmode=disable"])
def test_neon_config_rejects_invalid(monkeypatch, url):
    monkeypatch.setenv("DATABASE_URL", url)
    with pytest.raises(config.ConfigurationError):
        config.database_url()


def test_neon_config_accepts_tls(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:test@example.neon.tech/db?sslmode=require")
    assert config.database_url().drivername == "postgresql+psycopg"


def test_token_hash_and_backend_access(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", os.urandom(32).hex())
    uid = uuid4()
    db = MagicMock()
    user = SimpleNamespace(id=uid)
    db.get.return_value = user
    token = auth.issue(uid)
    assert auth.current_user(token, db) is user
    claims = jwt.decode(token, options={"verify_signature": False})
    claims["exp"] = datetime.now(UTC) - timedelta(seconds=1)
    for bad in (jwt.encode(claims, config.jwt_key(), algorithm="HS256"), token + ".invalid"):
        with pytest.raises(HTTPException) as err:
            auth.current_user(bad, db)
        assert err.value.status_code == 401
    hashed = auth.passwords.hash("sample password")
    assert hashed.startswith("$argon2id$") and auth.passwords.verify(hashed, "sample password")
    db.scalar.side_effect = [SimpleNamespace(id=uuid4(), owner_id=uuid4()), None]
    with pytest.raises(HTTPException) as err:
        files.access(db, uuid4(), user)
    assert err.value.status_code == 404


def test_safe_filename():
    assert files.safe_name(r"..\..\report.txt") == "report.txt"
    assert files.safe_name("/tmp/file\r\n") == "file__"
