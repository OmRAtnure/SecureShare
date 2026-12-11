"""Upgrade a 0003 development database and verify existing rows before committing."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from app.core.config import BACKEND
from app.database.session import engine
from app.models.tables import Base


def snapshot(conn):
    result = {}
    for name in sorted(Base.metadata.tables):
        # Table identifiers come only from the application's fixed ORM metadata.
        row = "to_jsonb(t) - 'permission_level'" if name == "access_permissions" else "to_jsonb(t)"
        result[name] = conn.execute(text(f"""
            SELECT count(*), md5(string_agg(d, '' ORDER BY d))
            FROM (SELECT md5(({row})::text) AS d FROM {name} t) s
        """)).one()
    return result


def main():
    with engine().begin() as conn:
        if conn.scalar(text("SELECT version_num FROM alembic_version")) != "0003_revoked_tokens":
            raise RuntimeError("Expected migration 0003. Use alembic current to inspect.")
        conn.execute(text("SET LOCAL lock_timeout = '10s'"))
        conn.execute(text("LOCK TABLE " + ", ".join(sorted(Base.metadata.tables)) + " IN SHARE ROW EXCLUSIVE MODE"))
        before = snapshot(conn)
        cfg = Config(str(BACKEND / "alembic.ini"))
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "0004_permission_levels")
        if before != snapshot(conn) or conn.scalar(text(
                "SELECT count(*) FROM access_permissions WHERE permission_level IS DISTINCT FROM 'VIEW_DOWNLOAD'")):
            raise RuntimeError("Migration preservation check failed")
        states = conn.execute(text("SELECT active, count(*) FROM access_permissions GROUP BY active")).all()
    print("Committed 0004. Existing rows and values preserved:", {k: v[0] for k, v in before.items()})
    print("Migrated grant counts by active flag:", dict(states))


if __name__ == "__main__":
    main()
