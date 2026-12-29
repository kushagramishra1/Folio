import os
from alembic import context
from db import database, engine, local, meta

target = os.getenv("MIGRATION_DATABASE_URL")
if not local and not target:
    raise RuntimeError("Set MIGRATION_DATABASE_URL for hosted migrations")
with (database(target) if target else engine).connect() as conn:
    context.configure(connection=conn, target_metadata=meta)
    with context.begin_transaction():
        context.run_migrations()
