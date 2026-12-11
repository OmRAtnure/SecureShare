from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, ForeignKeyConstraint, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Row:
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class User(Row, Base):
    __tablename__ = "users"
    username: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    keys: Mapped["Keys"] = relationship(back_populates="user")


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"
    jti: Mapped[UUID] = mapped_column(primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    revoked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Keys(Row, Base):
    __tablename__ = "user_crypto_keys"
    __table_args__ = (UniqueConstraint("id", "user_id"),)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), unique=True)
    kem_public: Mapped[bytes]
    kem_private_box: Mapped[bytes]
    sign_public: Mapped[bytes]
    sign_private_box: Mapped[bytes]
    suite: Mapped[str]
    user: Mapped[User] = relationship(back_populates="keys")


class File(Row, Base):
    __tablename__ = "files"
    __table_args__ = (CheckConstraint("version > 0 AND size >= 0"),)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str]
    version: Mapped[int] = mapped_column(default=1)
    size: Mapped[int] = mapped_column(default=0)
    status: Mapped[str] = mapped_column(index=True)
    verification: Mapped[str] = mapped_column(default="UNCHECKED")
    chunks: Mapped[list["Chunk"]] = relationship(order_by="Chunk.position")


class Chunk(Row, Base):
    __tablename__ = "file_chunks"
    __table_args__ = (UniqueConstraint("file_id", "position"), CheckConstraint("position >= 0 AND size > 0"))
    file_id: Mapped[UUID] = mapped_column(ForeignKey("files.id"))
    position: Mapped[int]
    cid: Mapped[str | None]
    pin_id: Mapped[str | None]
    digest: Mapped[str]
    size: Mapped[int]

    replicas: Mapped[list["Replica"]] = relationship(order_by="Replica.provider")


class Replica(Row, Base):
    __tablename__ = "chunk_replicas"
    __table_args__ = (UniqueConstraint("chunk_id", "provider"),
                      CheckConstraint("provider IN ('pinata','filebase')"))
    chunk_id: Mapped[UUID] = mapped_column(ForeignKey("file_chunks.id"))
    provider: Mapped[str]
    cid: Mapped[str | None] = mapped_column(index=True)
    object_id: Mapped[str | None]
    status: Mapped[str]
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None]


class Manifest(Row, Base):
    __tablename__ = "file_manifests"
    file_id: Mapped[UUID] = mapped_column(ForeignKey("files.id"), unique=True)
    signing_key_id: Mapped[UUID] = mapped_column(ForeignKey("user_crypto_keys.id"))
    document: Mapped[dict] = mapped_column(JSONB)
    signature: Mapped[bytes]
    commitment: Mapped[str]


class Envelope(Row, Base):
    __tablename__ = "key_envelopes"
    __table_args__ = (UniqueConstraint("file_id", "recipient_id"),
                      ForeignKeyConstraint(["key_id", "recipient_id"], ["user_crypto_keys.id", "user_crypto_keys.user_id"]))
    file_id: Mapped[UUID] = mapped_column(ForeignKey("files.id"))
    recipient_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    key_id: Mapped[UUID]
    capsule: Mapped[bytes]
    wrapped: Mapped[bytes]
    suite: Mapped[str]


class Permission(Row, Base):
    __tablename__ = "access_permissions"
    __table_args__ = (UniqueConstraint("file_id", "recipient_id"),
                      CheckConstraint("permission_level IN ('VIEW_ONLY', 'VIEW_DOWNLOAD')",
                                      name="ck_permission_level"))
    file_id: Mapped[UUID] = mapped_column(ForeignKey("files.id"))
    recipient_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    active: Mapped[bool]
    permission_level: Mapped[str] = mapped_column(server_default="VIEW_DOWNLOAD")


class Audit(Row, Base):
    __tablename__ = "audit_logs"
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    file_id: Mapped[UUID | None] = mapped_column(ForeignKey("files.id"), index=True)
    action: Mapped[str]
    outcome: Mapped[str]


class ChainRecord(Row, Base):
    __tablename__ = "blockchain_records"
    file_id: Mapped[UUID] = mapped_column(ForeignKey("files.id"), unique=True)
    tx_hash: Mapped[str] = mapped_column(unique=True)
    block_number: Mapped[int | None]
    contract: Mapped[str]
    chain_id: Mapped[int]
    status: Mapped[str]
