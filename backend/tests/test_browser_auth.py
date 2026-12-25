from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient

from app.database.session import session
from app.main import app
from app.services import files
from app.services.security import auth

BASE = "/api/v1/auth"
ORIGIN = "http://127.0.0.1:5173"
WEB = {"X-SecureShare-Client": "web", "Origin": ORIGIN}
FORM = {"username": "fixture", "password": "fixture-only"}


@pytest.fixture
def browser(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", uuid4().hex + uuid4().hex)
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
    user = SimpleNamespace(id=uuid4(), username=FORM["username"], password_hash=auth.passwords.hash(FORM["password"]))
    db = MagicMock()
    db.get.side_effect = lambda model, key: user if model is auth.User and key == user.id else None
    monkeypatch.setattr(files, "one", lambda *args, **kwargs: user)
    monkeypatch.setitem(app.dependency_overrides, session, lambda: db)
    with TestClient(app, base_url="https://testserver") as client:
        yield client, db, user


def test_cookie_login_identity_and_logout(browser):
    client, db, user = browser
    login = client.post(BASE + "/login", data=FORM, headers=WEB)
    assert login.status_code == 204 and not login.content
    assert login.headers["cache-control"] == "no-store"
    attributes = set(login.headers["set-cookie"].split("; ")[1:])
    assert attributes == {"HttpOnly", "Secure", "SameSite=strict", "Max-Age=1800", "Path=/api/v1"}
    claims = jwt.decode(client.cookies[auth.COOKIE], auth.jwt_key(), algorithms=["HS256"], audience="be-files-api")
    assert claims["exp"] - claims["iat"] == 1800
    me = client.get(BASE + "/me", headers=WEB)
    assert me.json() == {"id": str(user.id), "username": user.username}
    assert me.headers["x-session-expires"] == str(claims["exp"])
    assert me.headers["cache-control"] == "no-store" and "set-cookie" not in me.headers
    assert client.get(BASE + "/me", headers={**WEB, "Authorization": "Bearer invalid"}).status_code == 401
    assert auth.COOKIE in client.cookies
    logout = client.post(BASE + "/logout", headers=WEB)
    assert logout.status_code == 204 and auth.COOKIE not in client.cookies
    db.scalar.assert_called_once()
    assert client.get(BASE + "/me", headers=WEB).status_code == 401


def test_bearer_compatibility(browser):
    client, _, _ = browser
    login = client.post(BASE + "/login", data=FORM, headers={"Origin": "http://127.0.0.1:8000"})
    assert login.status_code == 200 and "set-cookie" not in login.headers
    headers = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert client.get(BASE + "/me", headers=headers).status_code == 200
    assert client.post(BASE + "/logout", headers=headers).status_code == 204


def test_browser_csrf_and_cors(browser):
    client, db, user = browser
    web = {"X-SecureShare-Client": "web"}
    for origin in ({}, {"Origin": "null"}, {"Origin": ORIGIN + ".evil.example"}):
        assert client.post(BASE + "/login", data=FORM, headers={**web, **origin}).status_code == 403
    client.cookies.set(auth.COOKIE, auth.issue(user.id))
    for headers in ({}, web, {"Origin": ORIGIN}, {**web, "Origin": "https://evil.example"}):
        assert client.post(BASE + "/logout", headers=headers).status_code == 403
    assert client.get(BASE + "/me").status_code == 403
    db.scalar.assert_not_called()
    preflight = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "X-SecureShare-Client"}
    client.cookies.clear()
    denied = client.options(BASE + "/logout", headers={**preflight, "Origin": "https://evil.example"})
    assert denied.status_code == 400 and "access-control-allow-origin" not in denied.headers
    allowed = client.options(BASE + "/logout", headers={**preflight, "Origin": ORIGIN})
    assert allowed.status_code == 200 and allowed.headers["access-control-allow-origin"] == ORIGIN
    assert allowed.headers["access-control-allow-credentials"] == "true"


@pytest.mark.parametrize("state", ["invalid", "expired", "revoked"])
def test_invalid_session_is_cleared(browser, state):
    client, db, user = browser
    token = auth.issue(user.id)
    if state == "invalid":
        token = "invalid"
    if state == "expired":
        claims = jwt.decode(token, auth.jwt_key(), algorithms=["HS256"], audience="be-files-api")
        token = jwt.encode({**claims, "iat": 1, "exp": 1801}, auth.jwt_key(), algorithm="HS256")
    if state == "revoked":
        db.get.side_effect = lambda model, key: object() if model is auth.RevokedToken else user
    response = client.get(BASE + "/me", headers={**WEB, "Cookie": auth.COOKIE + "=" + token})
    assert response.status_code == 401
    assert "Max-Age=0" in response.headers["set-cookie"]
    if state != "revoked":
        db.get.assert_not_called()
