"""Persist individual access-token revocations."""
from alembic import op
import sqlalchemy as sa

revision = "0003_revoked_tokens"
down_revision = "0002_chunk_replicas"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("revoked_tokens",
        sa.Column("jti", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_revoked_tokens_user_id", "revoked_tokens", ["user_id"])
    op.create_index("ix_revoked_tokens_expires_at", "revoked_tokens", ["expires_at"])


def downgrade():
    # Dropping active revocations would allow replay if the signing key stays in use.
    op.execute("""DO $$ BEGIN IF EXISTS (SELECT 1 FROM revoked_tokens WHERE expires_at > now())
                  THEN RAISE EXCEPTION 'Wait for revoked tokens to expire before downgrading';
                  END IF; END $$""")
    op.drop_table("revoked_tokens")
