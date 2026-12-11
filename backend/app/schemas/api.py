from datetime import datetime
from uuid import UUID
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Registration(Input):
    username: str = Field(pattern=r"^[a-zA-Z0-9_.-]{3,64}$")
    password: SecretStr

    @field_validator("password")
    @classmethod
    def password_length(cls, value):
        if not 12 <= len(value.get_secret_value()) <= 128:
            raise ValueError("Expected 12 to 128 characters")
        return value


Level = Literal["VIEW_ONLY", "VIEW_DOWNLOAD"]


class ChangeLevel(Input):
    permission_level: Level


class Share(Input):
    recipient_id: UUID
    permission_level: Level = "VIEW_DOWNLOAD"


class View(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserView(View):
    id: UUID
    username: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class FileView(View):
    effective_permission: Literal["OWNER", "VIEW_ONLY", "VIEW_DOWNLOAD"] = "OWNER"
    id: UUID
    owner_id: UUID
    name: str
    version: int
    size: int
    status: str
    verification: str
    created_at: datetime


class PermissionView(View):
    recipient_id: UUID
    recipient_username: str
    permission_level: Level
    active: bool


class AuditView(View):
    file_id: UUID | None
    action: str
    outcome: str
    created_at: datetime
