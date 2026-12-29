"""Safe checks. The test organization is always rolled back."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import inspect, text


def check():
    import db as d

    if d.engine.dialect.name != "postgresql":
        raise RuntimeError()
    print("PASS PostgreSQL configuration")
    with d.engine.connect() as c:
        try:
            if c.connection.driver_connection.pgconn.ssl_in_use:
                print("PASS client TLS")
            elif not d.local:
                raise RuntimeError()
            else:
                print("SKIP local loopback TLS")
            if c.scalar(text("select version_num from alembic_version")) != "003":
                raise RuntimeError()
            print("PASS migration head")
            inspector = inspect(c)
            for t in d.meta.sorted_tables:
                c.execute(t.select().limit(0))
            for table, name in [("jobs", "ix_jobs_claim"), ("applications", "ix_apps_doc")]:
                if name not in {i["name"] for i in inspector.get_indexes(table)}:
                    raise RuntimeError()
            print("PASS tables, indexes and read access")
            i = d.add(c, d.organizations, name="Rollback probe")
        finally:
            c.rollback()
        if c.scalar(d.organizations.select().where(d.organizations.c.id == i)):
            raise RuntimeError()
        print("PASS write and rollback")


if __name__ == "__main__":
    try:
        check()
    except Exception:
        print("FAIL database check. Verify URL, SSL, permissions and revision.")
        sys.exit(1)
