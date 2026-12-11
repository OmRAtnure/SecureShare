"""Read-only scoped fixture evidence for the Edge test. Emit counts and a digest only."""
import hashlib
import json
import sys
from pathlib import Path
from uuid import UUID

from sqlalchemy import select, text

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database.session import engine
from app.models.tables import Audit, ChainRecord, Chunk, Envelope, Manifest, Replica


def inspect(file_id):
    h = hashlib.sha256()
    with engine().connect() as conn:
        for model in (Envelope, Chunk, Manifest, ChainRecord, Replica):
            table = model.__tablename__
            # updated_at can reflect routine read checks; compare immutable custody fields separately.
            if model is Replica:
                stmt = """SELECT r.id,r.provider,r.cid,r.object_id FROM chunk_replicas r
                          JOIN file_chunks c ON c.id=r.chunk_id WHERE c.file_id=:fid ORDER BY r.id"""
            else:
                stmt = f"SELECT to_jsonb(t) - 'updated_at' FROM {table} t WHERE file_id=:fid ORDER BY id"
            rows = conn.execute(text(stmt), {"fid": file_id}).all()
            h.update(json.dumps([list(row) for row in rows], sort_keys=True, default=str).encode())
            if model is Envelope:
                envelopes = len(rows)
        actions = conn.scalars(select(Audit.action).where(Audit.file_id == file_id).distinct()).all()
    return {"envelopes": envelopes, "fingerprint": h.hexdigest(), "actions": actions}


if __name__ == "__main__":
    print(json.dumps(inspect(UUID(sys.argv[1]))))
