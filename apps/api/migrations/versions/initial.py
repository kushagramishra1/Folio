from alembic import op
from db import meta

revision = "001"
down_revision = None


def upgrade():
    conn = op.get_bind()
    meta.create_all(conn)
    if conn.dialect.name == "postgresql":
        for table in meta.sorted_tables:
            op.execute(f'ALTER TABLE "{table.name}" ENABLE ROW LEVEL SECURITY')
            op.execute(f'REVOKE ALL ON "{table.name}" FROM PUBLIC')
            for role in ("anon", "authenticated"):
                op.execute(
                    f"""DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname='{role}') THEN REVOKE ALL ON "{table.name}" FROM {role}; END IF; END $$"""
                )


def downgrade():
    meta.drop_all(op.get_bind())
