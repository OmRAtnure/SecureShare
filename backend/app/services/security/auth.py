from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import jwt_key, number
from app.database.session import session
from app.models.tables import User

passwords = PasswordHasher(type=Type.ID)
oauth = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def issue(user_id):
    now = datetime.now(UTC)
    return jwt.encode({"sub": str(user_id), "iat": now, "exp": now + timedelta(
        minutes=number("ACCESS_TOKEN_EXPIRE_MINUTES", 30, 1440)), "iss": "be-files", "aud": "be-files-api"},
        jwt_key(), algorithm="HS256")


def current_user(token: str = Depends(oauth), db: Session = Depends(session)):
    try:
        claims = jwt.decode(token, jwt_key(), algorithms=["HS256"], issuer="be-files", audience="be-files-api",
                            options={"require": ["exp", "iat", "sub"]})
        user_id = UUID(claims["sub"])
    except (ValueError, jwt.InvalidTokenError):
        user_id = None
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})
    return user
