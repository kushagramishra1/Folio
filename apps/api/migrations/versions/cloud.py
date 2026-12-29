from alembic import op
import sqlalchemy as sa
import db as d

revision = "003"
down_revision = "002"


def upgrade():
    c = op.get_bind()
    for t in (d.assignments, d.profiles, d.settings, d.uploads, d.artifacts):
        t.create(c, checkfirst=True)
    op.create_index("ix_jobs_claim", "jobs", ["stage", "updated", "created"])
    op.create_index("ix_apps_doc", "applications", ["org", "doc"])
    if c.dialect.name == "postgresql":
        for t in [*d.meta.sorted_tables, sa.table("alembic_version")]:
            op.execute(f'ALTER TABLE "{t.name}" ENABLE ROW LEVEL SECURITY')
            for role in ("anon", "authenticated", "public"):
                op.execute(
                    f"""DO $$ BEGIN IF '{role}'='public' OR EXISTS(SELECT FROM pg_roles WHERE rolname='{role}') THEN REVOKE ALL ON "{t.name}" FROM {role}; END IF; END $$"""
                )


def downgrade():
    raise RuntimeError("Preserve application records. Restore a reviewed backup instead.")
