from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import database_url


@lru_cache
def engine():
    return create_engine(database_url(), pool_pre_ping=True, hide_parameters=True,
                         connect_args={"connect_timeout": 8})


def session():
    with Session(engine(), expire_on_commit=False) as db:
        yield db
