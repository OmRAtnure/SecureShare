from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher, Type
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import jwt_key, number
from app.database.session import session
from app.models.tables import RevokedToken, User

passwords = PasswordHasher(type=Type.ID)
oauth = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)
COOKIE = "__Secure-secureshare"
COOKIE_OPTIONS = dict(path="/api/v1", secure=True, httponly=True, samesite="strict")


def credential(request: Request, bearer: str | None = Depends(oauth)):
    # An explicit, invalid Authorization header must never fall back to a cookie.
    token = bearer if "authorization" in request.headers else request.cookies.get(COOKIE)
    if not token:
        raise unauthorized()
    return token


def issue(user_id, response: Response | None = None):
    now = datetime.now(UTC)
    ttl = number("ACCESS_TOKEN_EXPIRE_MINUTES", 30, 1440) * 60
    token = jwt.encode({"sub": str(user_id), "jti": str(uuid4()), "iat": now,
                        "exp": now + timedelta(seconds=ttl), "iss": "be-files", "aud": "be-files-api"},
                       jwt_key(), algorithm="HS256")
    if response is not None:
        response.set_cookie(COOKIE, token, max_age=ttl, **COOKIE_OPTIONS)
    return token


@dataclass(frozen=True)
class Access:
    user: User
    jti: UUID
    expires_at: datetime


def unauthorized():
    return HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})


def current_access(token: str = Depends(credential), db: Session = Depends(session)):
    try:
        claims = jwt.decode(token, jwt_key(), algorithms=["HS256"], issuer="be-files", audience="be-files-api",
                            options={"require": ["exp", "iat", "sub", "iss", "aud", "jti"]})
        user_id = UUID(claims["sub"])
        jti = UUID(claims["jti"])
        if jti.version != 4 or str(jti) != claims["jti"]:
            raise ValueError("Invalid token identifier")
        expires_at = datetime.fromtimestamp(claims["exp"], UTC)
    except (ValueError, TypeError, OverflowError, OSError, jwt.InvalidTokenError):
        raise unauthorized() from None
    if db.get(RevokedToken, jti) is not None:
        raise unauthorized()
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized()
    return Access(user, jti, expires_at)


def current_user(access: Access = Depends(current_access)):
    return access.user
