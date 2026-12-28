from alembic import op
from db import shares

revision = "002"
down_revision = "001"


def upgrade():
    conn = op.get_bind()
    shares.create(conn, checkfirst=True)
    if conn.dialect.name == "postgresql":
        op.execute("ALTER TABLE shares ENABLE ROW LEVEL SECURITY")
        op.execute("REVOKE ALL ON shares FROM PUBLIC")


def downgrade():
    shares.drop(op.get_bind())
