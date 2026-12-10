"""Release only receipts recorded for the requested SecureShare file."""
from sqlalchemy import delete, exists, select, text, update
from fastapi import HTTPException

from app.models.tables import Envelope, Permission, Replica
from app.services.storage.replication import provider
from app.services.storage.transport import StorageError

RELEASED = ("REMOVED", "REFERENCE_RELEASED")
DELETABLE = ("COMPLETED", "FAILED", "CLEANUP_PENDING", "DELETE_PENDING", "DELETED")


def referenced(db, r):
    return db.scalar(select(exists().where(
        Replica.provider == r.provider, Replica.object_id == r.object_id,
        Replica.id != r.id, Replica.status.not_in(RELEASED))))


def preview(db, file):
    entries = []
    for chunk in file.chunks:
        for r in chunk.replicas:
            if r.status in RELEASED or r.status in ("REJECTED", "PENDING"):
                action = "no_remote_action"
            elif not r.object_id:
                action = "reconcile_unknown_write"
            elif referenced(db, r):
                action = "retain_shared_object"
            else:
                action = "remove_recorded_pin"
            entries.append({"index": chunk.position, "provider": r.provider, "cid": r.cid, "action": action})
    return {"file_id": file.id, "status": file.status, "eligible": file.status in DELETABLE, "replicas": entries}


def release(db, client, r):
    if r.status in RELEASED:
        return True
    if not r.object_id:
        if r.status in ("REJECTED", "PENDING"):
            r.status, r.error = "REMOVED", None
            return True
        r.error = "RECONCILE_UNKNOWN_WRITE"
        return False
    db.execute(text("SELECT pg_advisory_xact_lock(79462103)"))
    if referenced(db, r):
        r.status, r.error = "REFERENCE_RELEASED", None
        return True
    try:
        provider(r.provider, client).remove(r.cid, r.object_id)
        r.status, r.error = "REMOVED", None
        return True
    except StorageError as exc:
        r.status, r.error = "DELETE_PENDING", exc.code
        return False


def delete_file(db, client, file):
    if file.status not in DELETABLE:
        raise HTTPException(409, "Upload in progress or requires operator reconciliation")
    if file.status == "DELETED":
        return True
    # The API locks the file. Revoke future reads before the first remote operation.
    file.status = "DELETE_PENDING"
    db.execute(delete(Envelope).where(Envelope.file_id == file.id))
    db.execute(update(Permission).where(Permission.file_id == file.id).values(active=False))
    db.commit()
    complete = True
    for chunk in file.chunks:
        for entry in chunk.replicas:
            r = db.scalar(select(Replica).where(Replica.id == entry.id).with_for_update()
                          .execution_options(populate_existing=True))
            complete = release(db, client, r) and complete
            db.commit()
    if complete:
        file.status = "DELETED"
        db.commit()
    return complete
