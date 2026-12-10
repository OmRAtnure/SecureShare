"""Track per-provider pins without changing earlier signed manifests."""
from alembic import op
import sqlalchemy as sa

revision = "0002_chunk_replicas"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    for name in ("cid", "pin_id"):
        op.alter_column("file_chunks", name, nullable=True)
    op.create_table("chunk_replicas",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("chunk_id", sa.Uuid(), sa.ForeignKey("file_chunks.id"), nullable=False),
        sa.Column("provider", sa.String(), nullable=False),
        sa.Column("cid", sa.String()), sa.Column("object_id", sa.String()),
        sa.Column("status", sa.String(), nullable=False), sa.Column("error", sa.String()),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("chunk_id", "provider"), sa.CheckConstraint("provider IN ('pinata','filebase')"))
    op.create_index("ix_chunk_replicas_cid", "chunk_replicas", ["cid"])
    op.execute("""INSERT INTO chunk_replicas (id,chunk_id,provider,cid,object_id,status)
                  SELECT gen_random_uuid(),id,'pinata',cid,pin_id,'LEGACY' FROM file_chunks""")


def downgrade():
    # Refuse to discard active Filebase custody information or incomplete chunk intents.
    op.execute("""DO $$ BEGIN IF EXISTS (SELECT 1 FROM chunk_replicas WHERE provider='filebase')
                  THEN RAISE EXCEPTION 'Replica metadata exists; downgrade requires an explicit archival plan';
                  END IF; END $$""")
    for name in ("cid", "pin_id"):
        op.alter_column("file_chunks", name, nullable=False)
    op.drop_table("chunk_replicas")
