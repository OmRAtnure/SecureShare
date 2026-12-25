from typing import Annotated

import httpx
from app.services.storage import cleanup, replication
from urllib.parse import quote
from uuid import UUID, uuid4

from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import and_, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from app.core.config import sizes
from app.database.session import session
from app.models.tables import Audit, ChainRecord, Envelope, File, Manifest, Permission, RevokedToken, User
from app.schemas.api import AuditView, ChangeLevel, FileView, PermissionView, Registration, Share, Token, UserView
from app.services import files, preview
from app.services.security import auth, keys

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(session)]
Actor = Annotated[User, Depends(auth.current_user)]
PageSize = Annotated[int, Query(ge=1, le=200)]
Offset = Annotated[int, Query(ge=0)]
# Equalize password verification work for unknown usernames.
DUMMY_HASH = auth.passwords.hash(str(uuid4()))


@router.post("/auth/register", response_model=UserView, status_code=201)
def register(body: Registration, db: DB):
    user = User(id=uuid4(), username=body.username.lower(),
                password_hash=auth.passwords.hash(body.password.get_secret_value()))
    user.keys = keys.generate(user.id)
    db.add(user)
    try:
        db.flush()
        files.audit(db, user, None, "REGISTER", "SUCCESS")
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username unavailable") from None
    return user


@router.post("/auth/login", response_model=Token, responses={204: {"description": "Browser session established"}})
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DB, request: Request):
    user = files.one(db, User, username=form.username.lower())
    try:
        if len(form.password) > 128:
            raise VerificationError()
        auth.passwords.verify(user.password_hash if user else DUMMY_HASH, form.password)
    except VerificationError:
        if user:
            files.audit(db, user, None, "LOGIN", "DENIED")
            db.commit()
        raise HTTPException(401, "Invalid credentials") from None
    if not user:
        raise HTTPException(401, "Invalid credentials")
    browser = request.headers.get("x-secureshare-client") == "web"
    response = Response(status_code=204) if browser else None
    token = auth.issue(user.id, response)
    files.audit(db, user, None, "LOGIN", "SUCCESS")
    db.commit()
    return response if browser else Token(access_token=token)


@router.post("/auth/logout", status_code=204)
def logout(access: Annotated[auth.Access, Depends(auth.current_access)], db: DB, request: Request):
    statement = insert(RevokedToken).values(jti=access.jti, user_id=access.user.id, expires_at=access.expires_at)
    inserted = db.scalar(statement.on_conflict_do_nothing(index_elements=[RevokedToken.jti]).returning(RevokedToken.jti))
    if inserted is None:
        raise auth.unauthorized()
    files.audit(db, access.user, None, "LOGOUT", "SUCCESS")
    db.commit()
    response = Response(status_code=204)
    if "authorization" not in request.headers:
        response.delete_cookie(auth.COOKIE, **auth.COOKIE_OPTIONS)
    return response


@router.get("/auth/me", response_model=UserView)
def me(access: Annotated[auth.Access, Depends(auth.current_access)], response: Response):
    response.headers["X-Session-Expires"] = str(int(access.expires_at.timestamp()))
    return access.user


@router.get("/users/lookup", response_model=UserView)
def lookup_user(username: Annotated[str, Query(pattern=r"^[a-zA-Z0-9_.-]{3,64}$")], db: DB, user: Actor):
    recipient = files.one(db, User, username=username.lower())
    if not recipient:
        raise HTTPException(404, "Username unavailable")
    return recipient


@router.get("/upload-config")
def upload_config(user: Actor):
    return {"max_upload_bytes": sizes()[0]}


@router.post("/files/upload", response_model=FileView, status_code=201)
def upload(file: UploadFile, db: DB, user: Actor,
           idempotency_key: Annotated[UUID | None, Header()] = None):
    if file.size is not None and file.size > sizes()[0]:
        raise HTTPException(413, "File too large")
    uploaded = files.upload(db, user, file.filename, file.file, idempotency_key)
    return FileView.from_file(uploaded, user.username, "OWNER")


@router.get("/files", response_model=list[FileView])
def list_files(db: DB, user: Actor, limit: PageSize = 50, offset: Offset = 0):
    rows = db.execute(
        select(File, User.username, Permission.permission_level)
        .join(User, User.id == File.owner_id)
        .outerjoin(Permission, and_(Permission.file_id == File.id, Permission.recipient_id == user.id,
                                    Permission.active.is_(True), File.status == "COMPLETED"))
        .where(or_(File.owner_id == user.id, Permission.id.is_not(None)))
        .order_by(File.created_at.desc(), File.id).offset(offset).limit(limit)
    )
    return [FileView.from_file(file, username, level or "OWNER") for file, username, level in rows]


@router.get("/files/{file_id}", response_model=FileView)
def detail(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, completed=False)
    owner = user if file.owner_id == user.id else db.get(User, file.owner_id)
    return FileView.from_file(file, owner.username, file.effective_permission)


@router.get("/files/{file_id}/download")
def download(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, lock=True, action="DOWNLOAD")
    plain = files.verified_copy(db, file, user, "DOWNLOAD")

    def blocks():
        try:
            while block := plain.read(262144):
                yield block
        finally:
            plain.close()
    return StreamingResponse(blocks(), media_type="application/octet-stream", background=BackgroundTask(plain.close),
                             headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(file.name, safe=""),
                                      "Cache-Control": "no-store", "Content-Length": str(file.size)})


@router.get("/files/{file_id}/preview")
def preview_metadata(file_id: UUID, db: DB, user: Actor):
    return preview.deliver(db, file_id, user)


@router.get("/files/{file_id}/preview/{page}", response_class=Response,
            responses={200: {"content": {"image/png": {}}}})
def preview_page(file_id: UUID, page: Annotated[int, Path(ge=1)], db: DB, user: Actor):
    return preview.deliver(db, file_id, user, page)


@router.post("/files/{file_id}/verify")
def verify(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, lock=True, action="VERIFY")
    files.verified_copy(db, file, user, "VERIFY").close()
    return {"verification": file.verification}


@router.get("/files/{file_id}/replicas")
def replicas(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True, completed=False)
    return replication.inspect_file(file)


@router.get("/files/{file_id}/deletion-preview")
def deletion_preview(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True, completed=False)
    return cleanup.preview(db, file)


@router.delete("/files/{file_id}")
def delete_file(file_id: UUID, confirm: UUID, db: DB, user: Actor, response: Response):
    file = files.access(db, file_id, user, owner=True, completed=False, lock=True, action="DELETE")
    if confirm != file_id:
        raise HTTPException(409, "Confirm the file ID from deletion-preview")
    with httpx.Client(timeout=httpx.Timeout(45, connect=8)) as client:
        done = cleanup.delete_file(db, client, file)
    files.audit(db, user, file, "DELETE", file.status)
    db.commit()
    response.status_code = 200 if done else 202
    return {"status": file.status}


@router.get("/files/{file_id}/integrity")
def integrity(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user)
    manifest = files.one(db, Manifest, file_id=file.id)
    record = files.one(db, ChainRecord, file_id=file.id)
    if not manifest or not record:
        raise HTTPException(409, "Missing integrity records")
    return {"last_verification": file.verification, "manifest_sha256": manifest.commitment,
            "transaction": record.tx_hash, "block": record.block_number, "contract": record.contract,
            "chain_id": record.chain_id}


@router.post("/files/{file_id}/share", response_model=PermissionView)
def share(file_id: UUID, body: Share, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True, lock=True, action="SHARE")
    recipient = db.get(User, body.recipient_id)
    if not recipient or recipient.id == user.id:
        raise HTTPException(422, "Choose a registered recipient other than the owner")
    grant = files.one(db, Permission, file_id=file.id, recipient_id=recipient.id)
    if grant and grant.active:
        if grant.permission_level != body.permission_level:
            raise HTTPException(409, "Use change permission for an active grant")
        return permission_view(grant, recipient.username)
    env = files.one(db, Envelope, file_id=file.id, recipient_id=user.id)
    dek = keys.recover(file, user.keys, env)
    db.add(keys.make_envelope(file, recipient.keys, dek))
    if grant is None:
        grant = Permission(file_id=file.id, recipient_id=recipient.id)
        db.add(grant)
    grant.active = True
    grant.permission_level = body.permission_level
    files.audit(db, user, file, "SHARE", "SUCCESS")
    db.commit()
    return permission_view(grant, recipient.username)


def permission_view(grant, username):
    return PermissionView(recipient_id=grant.recipient_id, recipient_username=username,
                          permission_level=grant.permission_level, active=grant.active)


@router.patch("/files/{file_id}/share/{recipient_id}", response_model=PermissionView)
def change_permission(file_id: UUID, recipient_id: UUID, body: ChangeLevel, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True, lock=True, action="CHANGE_PERMISSION")
    grant = files.one(db, Permission, file_id=file.id, recipient_id=recipient_id, active=True)
    if not grant:
        raise HTTPException(404, "Active permission unavailable")
    if grant.permission_level != body.permission_level:
        grant.permission_level = body.permission_level
        files.audit(db, user, file, "CHANGE_PERMISSION", body.permission_level)
    result = permission_view(grant, db.get(User, recipient_id).username)
    db.commit()
    return result


@router.get("/files/{file_id}/permissions", response_model=list[PermissionView])
def permissions(file_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True)
    rows = db.execute(select(Permission, User.username).join(User, User.id == Permission.recipient_id)
                      .where(Permission.file_id == file.id).order_by(User.username))
    return [permission_view(grant, name) for grant, name in rows]


@router.delete("/files/{file_id}/share/{recipient_id}", status_code=204)
def revoke(file_id: UUID, recipient_id: UUID, db: DB, user: Actor):
    file = files.access(db, file_id, user, owner=True, lock=True, action="REVOKE")
    grant = files.one(db, Permission, file_id=file.id, recipient_id=recipient_id)
    if not grant:
        raise HTTPException(404, "Permission unavailable")
    if grant.active:
        grant.active = False
        env = files.one(db, Envelope, file_id=file.id, recipient_id=recipient_id)
        if env:
            db.delete(env)
        files.audit(db, user, file, "REVOKE", "SUCCESS")
        db.commit()
    return Response(status_code=204)


@router.get("/audit", response_model=list[AuditView])
def audit_log(db: DB, user: Actor, limit: PageSize = 50, offset: Offset = 0):
    # Keep the event even when the actor can no longer see the file.
    shared = select(Permission.id).where(
        Permission.file_id == File.id, Permission.recipient_id == user.id,
        Permission.active.is_(True)).exists()
    visible = or_(File.owner_id == user.id, and_(File.status == "COMPLETED", shared))
    return db.execute(
        select(Audit.file_id, Audit.action, Audit.outcome, Audit.created_at, File.name.label("file_name"))
        .outerjoin(File, and_(File.id == Audit.file_id, visible))
        .where(Audit.actor_id == user.id)
        .order_by(Audit.created_at.desc(), Audit.id).offset(offset).limit(limit)
    ).mappings().all()
