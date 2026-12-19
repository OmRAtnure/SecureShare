"""Check the audit projection without touching a configured database."""
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.v1.routes import audit_log
from app.models.tables import Audit, File, Permission, User
from app.schemas.api import AuditView


def test_names_follow_current_access_without_losing_audit_history():
    engine = create_engine("sqlite://")
    for model in (User, File, Permission, Audit):
        model.__table__.create(engine)
    with Session(engine) as db:
        owner, guest = [User(username=name, password_hash="unused") for name in ("owner", "guest")]
        db.add_all([owner, guest])
        db.flush()
        file = File(name="private.txt", owner_id=owner.id, status="COMPLETED")
        db.add(file)
        db.flush()
        grant = Permission(recipient_id=guest.id, file_id=file.id, active=False, permission_level="VIEW_ONLY")
        db.add_all([grant, Audit(actor_id=owner.id, file_id=file.id, action="UPLOAD", outcome="SUCCESS"),
                    Audit(actor_id=guest.id, file_id=file.id, action="ACCESS", outcome="DENIED"),
                    Audit(actor_id=guest.id, action="LOGIN", outcome="SUCCESS")])

        def events(user):
            return {row.action: AuditView.model_validate(row) for row in audit_log(db, user)}

        before = events(guest)
        assert set(before) == {"ACCESS", "LOGIN"}
        assert before["ACCESS"].file_id == file.id
        assert all(event.file_name is None for event in before.values())
        grant.active = True
        assert events(guest)["ACCESS"].file_name == file.name
        grant.permission_level = "VIEW_DOWNLOAD"
        assert events(guest)["ACCESS"].file_name == file.name
        file.status = "DELETE_PENDING"
        assert events(guest) == before
        file.status, grant.active = "COMPLETED", False
        assert events(guest) == before
        assert events(owner)["UPLOAD"].file_name == file.name
        assert audit_log(db, guest, limit=1, offset=1) == audit_log(db, guest)[1:]
