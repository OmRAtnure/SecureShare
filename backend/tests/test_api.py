import os
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID, uuid4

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
    db.get.side_effect = lambda model, key: user if model is auth.User and key == uid else None
    token = auth.issue(uid)
    assert auth.current_user(auth.current_access(token, db)) is user
    claims = jwt.decode(token, options={"verify_signature": False})
    claims["exp"] = datetime.now(UTC) - timedelta(seconds=1)
    for bad in (jwt.encode(claims, config.jwt_key(), algorithm="HS256"), token + ".invalid"):
        with pytest.raises(HTTPException) as err:
            auth.current_access(bad, db)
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


def test_workspace_lookup_and_upload_limit(monkeypatch):
    user = SimpleNamespace(id=uuid4(), username="recipient", password_hash="private")
    db = MagicMock()
    db.scalar.return_value = user
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "7")
    app.dependency_overrides[session] = lambda: db
    try:
        with TestClient(app) as client:
            lookup = "/api/v1/users/lookup"
            assert client.get(lookup, params={"username": "recipient"}).status_code == 401
            assert client.get("/api/v1/upload-config").status_code == 401
            app.dependency_overrides[auth.current_user] = lambda: user
            assert client.get("/api/v1/upload-config").json() == {"max_upload_bytes": 7 * 1048576}
            assert client.get(lookup, params={"username": "Recipient"}).json() == {
                "id": str(user.id), "username": "recipient"}
            assert client.get(lookup, params={"username": "rec*"}).status_code == 422
            db.scalar.return_value = None
            assert client.get(lookup, params={"username": "rec"}).status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_same_second_tokens_and_required_claims(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", os.urandom(32).hex())
    fixed = datetime.now(UTC)
    monkeypatch.setattr(auth, "datetime", type("Clock", (datetime,), {"now": staticmethod(lambda tz: fixed)}))
    uid = uuid4()
    a, b = auth.issue(uid), auth.issue(uid)
    def decode(token):
        return jwt.decode(token, config.jwt_key(), algorithms=["HS256"], issuer="be-files", audience="be-files-api")
    first, second = decode(a), decode(b)
    assert first["iat"] == second["iat"] and first["exp"] == second["exp"]
    assert UUID(first["jti"]).version == 4 and first["jti"] != second["jti"] and a != b
    for value in (None, "", "invalid", str(UUID(int=0)), 123):
        claims = dict(first, jti=value)
        if value is None:
            del claims["jti"]
        with pytest.raises(HTTPException) as denied:
            auth.current_access(jwt.encode(claims, config.jwt_key(), algorithm="HS256"), MagicMock())
        assert denied.value.status_code == 401


def test_revocation_store_unavailable_fails_closed(monkeypatch):
    from sqlalchemy.exc import OperationalError
    monkeypatch.setenv("JWT_SECRET_KEY", os.urandom(32).hex())
    db = MagicMock()
    db.get.side_effect = OperationalError(None, None, RuntimeError())
    token = auth.issue(uuid4())
    app.dependency_overrides[session] = lambda: db
    try:
        with TestClient(app) as client:
            assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer " + token}).status_code == 503
        assert db.get.call_count == 1
    finally:
        app.dependency_overrides.pop(session)
