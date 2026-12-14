import io
import os
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import BACKEND
from app.database.session import engine
from app.models.tables import Base, File, Permission, User
from app.services.security import keys


def test_initial_migration_offline():
    output = io.StringIO()
    cfg = Config(str(BACKEND / "alembic.ini"), output_buffer=output)
    command.upgrade(cfg, "head", sql=True)
    sql = output.getvalue()
    for name in Base.metadata.tables:
        assert f"CREATE TABLE {name} (" in sql
    assert "FOREIGN KEY(key_id, recipient_id)" in sql
    assert "UNIQUE (file_id, position)" in sql
    assert "JSONB" in sql and "BYTEA" in sql
    assert "ck_permission_level" in sql and "DEFAULT 'VIEW_DOWNLOAD' NOT NULL" in sql


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_LIVE_DB") != "1", reason="requires Neon temporary tables")
def test_existing_permission_migration():
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from importlib import import_module
    migration = import_module("migrations.versions.0004_permission_levels")
    with engine().begin() as conn:
        conn.execute(text("CREATE TEMP TABLE access_permissions (id int PRIMARY KEY, active bool) ON COMMIT DROP"))
        conn.execute(text("SET LOCAL search_path TO pg_temp"))
        conn.execute(text("INSERT INTO access_permissions VALUES (1, true), (2, false)"))
        with Operations.context(MigrationContext.configure(conn)):
            migration.upgrade()
        assert conn.execute(text("SELECT * FROM access_permissions ORDER BY id")).all() == [
            (1, True, "VIEW_DOWNLOAD"), (2, False, "VIEW_DOWNLOAD")]
        with pytest.raises(IntegrityError), conn.begin_nested():
            conn.execute(text("UPDATE access_permissions SET permission_level = 'INVALID' WHERE id = 1"))


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_LIVE_DB") != "1", reason="set RUN_LIVE_DB=1 with a disposable Neon branch")
def test_live_neon_schema_constraints_and_relationships():
    cfg = Config(str(BACKEND / "alembic.ini"))
    command.upgrade(cfg, "head")
    command.check(cfg)
    with Session(engine()) as db:
        assert db.scalar(text("SELECT 1")) == 1
        uid = uuid4()
        user = User(id=uid, username=uid.hex, password_hash="test-fixture-unused")
        user.keys = keys.generate(uid)
        db.add(user)
        db.flush()
        db.expire_all()
        assert db.get(User, uid).keys.user_id == uid
        with pytest.raises(IntegrityError), db.begin_nested():
            db.add(User(username=uid.hex, password_hash="test-fixture-unused"))
            db.flush()
        with pytest.raises(IntegrityError), db.begin_nested():
            db.add(File(owner_id=uuid4(), name="fk", status="PENDING"))
            db.flush()
        db.rollback()
        assert db.get(User, uid) is None


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_LIVE_DB") != "1", reason="requires a development Neon database")
def test_file_list_owner_names_and_access():
    from app.api.v1.routes import list_files

    # Exercise the production join with only transaction-local fixtures.
    with Session(engine()) as db:
        owner, viewer = [User(username=uuid4().hex, password_hash="unused") for _ in range(2)]
        db.add_all([owner, viewer])
        db.flush()
        own = File(owner_id=viewer.id, name="own.txt", status="COMPLETED")
        shared = File(owner_id=owner.id, name="shared.txt", status="COMPLETED")
        hidden = File(owner_id=owner.id, name="revoked.txt", status="COMPLETED")
        db.add_all([own, shared, hidden])
        db.flush()
        grant = Permission(file_id=shared.id, recipient_id=viewer.id, active=True, permission_level="VIEW_ONLY")
        db.add_all([grant, Permission(file_id=hidden.id, recipient_id=viewer.id, active=False)])
        rows = list_files(db, viewer)
        assert {r.id: (r.owner_username, r.effective_permission) for r in rows} == {
            own.id: (viewer.username, "OWNER"), shared.id: (owner.username, "VIEW_ONLY")}
        assert list_files(db, viewer, limit=1, offset=1) == rows[1:]
        grant.permission_level = "VIEW_DOWNLOAD"
        assert next(r for r in list_files(db, viewer) if r.id == shared.id).effective_permission == "VIEW_DOWNLOAD"
        grant.active = False
        assert [r.id for r in list_files(db, viewer)] == [own.id]
        db.rollback()
