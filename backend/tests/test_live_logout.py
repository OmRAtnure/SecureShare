import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from threading import Barrier
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.core.config import jwt_key
from app.database.session import engine
from app.main import app
from app.models.tables import Audit, RevokedToken


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_LIVE_DB") != "1", reason="requires a migrated Neon test database")
def test_live_logout_and_concurrent_replay():
    credentials = {"username": "logout-" + uuid4().hex, "password": uuid4().hex}
    with TestClient(app) as client:
        base = "/api/v1"
        registered = client.post(base + "/auth/register", json=credentials)
        assert registered.status_code == 201
        uid = UUID(registered.json()["id"])

        def login():
            result = client.post(base + "/auth/login", data=credentials)
            assert result.status_code == 200
            return result.json()["access_token"]

        def bearer(token):
            return {"Authorization": "Bearer " + token}

        assert client.post(base + "/auth/login", data={**credentials, "password": "wrong"}).status_code == 401
        first, second = login(), login()
        if first == second:
            pytest.fail("Two successful logins returned the same token")
        claims = jwt.decode(first, jwt_key(), algorithms=["HS256"], issuer="be-files", audience="be-files-api")
        assert client.get(base + "/auth/me", headers=bearer(first)).status_code == 200
        # Force both requests past the authentication lookup before either INSERT executes.
        both_inserting = Barrier(2, timeout=40)
        def synchronize(conn, cursor, statement, parameters, context, executemany):
            if statement.startswith("INSERT INTO revoked_tokens"):
                both_inserting.wait()

        pool = engine()
        event.listen(pool, "before_cursor_execute", synchronize)
        try:
            with ThreadPoolExecutor(max_workers=2) as workers:
                results = [workers.submit(client.post, base + "/auth/logout", headers=bearer(first)) for _ in range(2)]
                responses = [task.result(timeout=60) for task in results]
        finally:
            event.remove(pool, "before_cursor_execute", synchronize)
        assert sorted(r.status_code for r in responses) == [204, 401]
        assert next(r for r in responses if r.status_code == 204).content == b""
        fid = str(uuid4())
        path = "/files/" + fid
        for method, route, kwargs in [
            ("GET", "/auth/me", {}), ("POST", "/auth/logout", {}), ("GET", "/audit", {}),
            ("GET", "/files", {}), ("GET", path, {}),
            ("POST", "/files/upload", {"files": {"file": ("test.bin", b"fixture")}}),
            ("POST", path + "/share", {"json": {"recipient_id": str(uid)}}),
            ("DELETE", path + "/share/" + str(uid), {}), ("GET", path + "/permissions", {}),
            ("GET", path + "/download", {}), ("POST", path + "/verify", {}),
            ("GET", path + "/preview", {}), ("GET", path + "/preview/1", {}),
            ("PATCH", path + "/share/" + str(uid), {"json": {"permission_level": "VIEW_ONLY"}}),
            ("GET", path + "/integrity", {}), ("GET", path + "/replicas", {}),
            ("GET", path + "/deletion-preview", {}), ("DELETE", path, {"params": {"confirm": fid}}),
        ]:
            response = client.request(method, base + route, headers=bearer(first), **kwargs)
            assert response.status_code == 401, (method, route, response.status_code)
            assert response.headers["WWW-Authenticate"] == "Bearer"
        third = login()
        if third in (first, second):
            pytest.fail("Fresh login reused an earlier token")
        for token in (second, third):
            assert client.get(base + "/auth/me", headers=bearer(token)).json()["id"] == str(uid)
        with Session(pool) as db:
            row = db.scalars(select(RevokedToken).where(RevokedToken.user_id == uid)).one()
            assert row.jti == UUID(claims["jti"]) and row.revoked_at is not None
            assert row.expires_at == datetime.fromtimestamp(claims["exp"], UTC)
            audit = db.scalars(select(Audit).filter_by(actor_id=uid, action="LOGOUT")).one()
            assert audit.outcome == "SUCCESS" and audit.file_id is None
