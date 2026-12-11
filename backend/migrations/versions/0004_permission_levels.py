"""Preserve existing grants at their original download capability."""
from alembic import op
import sqlalchemy as sa

revision = "0004_permission_levels"
down_revision = "0003_revoked_tokens"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("access_permissions", sa.Column("permission_level", sa.String(),
                  nullable=False, server_default="VIEW_DOWNLOAD"))
    op.create_check_constraint("ck_permission_level", "access_permissions",
                               "permission_level IN ('VIEW_ONLY', 'VIEW_DOWNLOAD')")


def downgrade():
    # Do not silently widen a restricted recipient's access.
    op.execute("""DO $$ BEGIN IF EXISTS (SELECT 1 FROM access_permissions
                  WHERE active AND permission_level = 'VIEW_ONLY')
                  THEN RAISE EXCEPTION 'Resolve active view-only grants before downgrade';
                  END IF; END $$""")
    op.drop_constraint("ck_permission_level", "access_permissions", type_="check")
    op.drop_column("access_permissions", "permission_level")
