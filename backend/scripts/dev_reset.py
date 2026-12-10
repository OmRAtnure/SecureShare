"""Preview by default. Operator-only cleanup for a quiesced SecureShare development branch."""
import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

import httpx
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, selectinload

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core.config import database_url, required
from app.database.session import engine
from app.models.tables import Base, Chunk, File, User
from app.services.storage.cleanup import DELETABLE, RELEASED, delete_file


def snapshot(db):
    files = db.scalars(select(File).order_by(File.id).options(
        selectinload(File.chunks).selectinload(Chunk.replicas))).all()
    users = [str(uid) for uid in db.scalars(select(User.id).order_by(User.id))]
    counts = {t.name: db.scalar(select(func.count()).select_from(t)) for t in Base.metadata.sorted_tables}
    receipts = []
    unresolved = 0
    for file in files:
        for chunk in file.chunks:
            for r in chunk.replicas:
                receipts.append((str(file.id), str(r.id), r.provider, r.cid, r.object_id, r.status))
                unresolved += not r.object_id and r.status not in (*RELEASED, "PENDING", "REJECTED")
    url = database_url()
    scope = (url.host, url.database, required("FILEBASE_BUCKET"), users,
             [(str(f.id), f.status) for f in files], sorted(receipts), counts)
    fingerprint = hashlib.sha256(json.dumps(scope, sort_keys=True).encode()).hexdigest()[:24]
    active = sum(f.status not in DELETABLE for f in files)
    pins = {(row[2], row[4]) for row in receipts if row[4] and row[5] not in RELEASED}
    return files, users, receipts, {"tables": counts, "tracked_remote_objects": dict(Counter(p for p, _ in pins)),
        "unresolved_writes": unresolved, "in_progress_files": active, "scope": fingerprint}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", metavar="PREVIEW_SCOPE")
    parser.add_argument("--details", action="store_true", help="show tracked file IDs, CIDs and receipt identifiers")
    args = parser.parse_args()
    with Session(engine(), expire_on_commit=False) as db:
        files, users, receipts, plan = snapshot(db)
        print(json.dumps(plan, indent=2))
        if args.details:
            for row in receipts:
                print(json.dumps(row))
        if not args.apply:
            return
        if args.apply != plan["scope"] or plan["in_progress_files"] or plan["unresolved_writes"]:
            raise SystemExit("Scope changed or unresolved operations require reconciliation. Preview again.")
        if not sys.stdin.isatty() or input("API stopped and development branch verified? Type RESET " + args.apply + ": ") != "RESET " + args.apply:
            raise SystemExit("Confirmation missing.")
        with httpx.Client(timeout=httpx.Timeout(45, connect=8)) as client:
            for file in files:
                db.refresh(file, with_for_update=True)
                if not delete_file(db, client, file):
                    raise SystemExit("Provider cleanup incomplete. Metadata retained. Preview before retrying.")
        # Lock this fixed table set and refuse to clear any newly added account or file.
        names = ", ".join(t.name for t in Base.metadata.sorted_tables)
        db.execute(text("LOCK TABLE " + names + " IN ACCESS EXCLUSIVE MODE"))
        if (set(db.scalars(select(File.id))) != {f.id for f in files}
                or {str(i) for i in db.scalars(select(User.id))} != set(users)):
            raise SystemExit("Database scope changed. Metadata retained.")
        db.execute(text("TRUNCATE TABLE " + names + " RESTRICT"))
        db.commit()
        print("Development application rows cleared. Schema and migration revision preserved.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("Reset stopped: " + type(exc).__name__) from None
