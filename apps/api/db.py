import os, uuid, datetime as dt
from dotenv import load_dotenv
from sqlalchemy import (
    Column,
    String,
    Integer,
    JSON,
    LargeBinary,
    Table,
    MetaData,
    ForeignKey,
    ForeignKeyConstraint,
    UniqueConstraint,
    create_engine,
    event,
)

from pathlib import Path
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

on_vercel = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
if not on_vercel:
    load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")
    load_dotenv(Path(__file__).with_name(".env"))
local = (
    not on_vercel
    and os.getenv(
        "APP_ENV", os.getenv("ENVIRONMENT", "production" if os.getenv("SUPABASE_URL") else "local")
    )
    == "local"
)
url = os.getenv("DATABASE_URL", "sqlite:///folio.db" if local else "")


def database(raw):
    if local and raw.startswith("sqlite"):
        return create_engine(raw, connect_args={"check_same_thread": False, "timeout": 30})
    try:
        parsed = make_url(raw)
        if parsed.drivername not in ("postgresql", "postgresql+psycopg") or not parsed.host:
            raise ValueError()
    except Exception:
        raise RuntimeError("Set a valid PostgreSQL connection URL") from None
    return create_engine(
        parsed.set(drivername="postgresql+psycopg"),
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={
            "sslmode": "require" if not local else parsed.query.get("sslmode", "require"),
            "connect_timeout": 8,
            "prepare_threshold": None,
        },
    )


# A public-config-only Preview can serve liveness, never tenant data.
preview_without_db = os.getenv("VERCEL_ENV") == "preview" and not url
engine = None if preview_without_db else database(url)
if engine is not None and engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def setup(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA journal_mode=WAL")


meta = MetaData()


def uid():
    return str(uuid.uuid4())


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def field(name, kind=String, **kw):
    return Column(name, kind, nullable=False, **kw)


def table(name, *fields, tenant=True):
    return Table(
        name,
        meta,
        field("id", primary_key=True, default=uid),
        field("created", default=now, index=True),
        *(
            [
                Column("org", String, ForeignKey("organizations.id"), nullable=False, index=True),
                UniqueConstraint("org", "id"),
            ]
            if tenant
            else []
        ),
        *fields,
    )


def ref(col, parent):
    return ForeignKeyConstraint(["org", col], [parent.c.org, parent.c.id])


organizations = table("organizations", field("name"), tenant=False)
users = table("users", field("email", unique=True), field("password"), tenant=False)
sessions = table("sessions", field("actor"), field("expires"), tenant=False)
members = table(
    "members", field("actor", index=True), field("access"), UniqueConstraint("org", "actor")
)
clients = table(
    "clients", field("name"), field("details", JSON), field("archived", Integer, default=0)
)
roles = table(
    "roles",
    field("client"),
    ref("client", clients),
    field("version", Integer),
    field("title"),
    field("state"),
    field("details", JSON),
)
versions = table(
    "versions",
    field("role"),
    ref("role", roles),
    field("number", Integer),
    field("criteria", JSON),
    UniqueConstraint("org", "role", "number"),
)
assignments = table(
    "assignments",
    field("actor"),
    field("client"),
    ref("client", clients),
    ForeignKeyConstraint(["org", "actor"], ["members.org", "members.actor"]),
    UniqueConstraint("org", "actor", "client"),
)
profiles = table("profiles", field("display_name", default=""), tenant=False)
settings = table("organization_settings", field("preferences", JSON), UniqueConstraint("org"))
uploads = table(
    "upload_tickets",
    field("actor"),
    field("filename"),
    field("size", Integer),
    field("versions", JSON),
    Column("receipt", JSON),
)
artifacts = table("artifacts", field("actor"), field("format"), field("digest"))
docs = table(
    "documents",
    field("digest"),
    field("name"),
    field("filename"),
    field("source"),
    field("original", LargeBinary),
    Column("extraction", JSON(none_as_null=True)),
    UniqueConstraint("org", "digest"),
)
apps = table(
    "applications",
    field("doc"),
    ref("doc", docs),
    field("role"),
    ref("role", roles),
    field("status", index=True, default="New"),
    field("revision", Integer, default=0),
    UniqueConstraint("org", "role", "doc"),
)
jobs = table(
    "jobs",
    field("doc"),
    ref("doc", docs),
    field("targets", JSON),
    field("actor"),
    field("stage", index=True),
    field("attempt", Integer, default=0),
    field("updated", default=now),
    field("error", default=""),
    field("request_key"),
    field("fingerprint"),
    UniqueConstraint("org", "request_key"),
)
results = table(
    "results",
    field("application"),
    ref("application", apps),
    field("version"),
    ref("version", versions),
    field("report", JSON),
    UniqueConstraint("org", "application", "version"),
)
events = table(
    "events",
    field("actor"),
    field("action"),
    field("subject", index=True),
    field("details", JSON, default=dict),
)
shares = table(
    "shares",
    field("token", unique=True),
    field("expires"),
    field("revoked", Integer, default=0),
    field("records", JSON),
)


def rows(c, t, o, *where):
    return [
        dict(r)
        for r in c.execute(t.select().where(t.c.org == o, *where).order_by(t.c.created)).mappings()
    ]


def one(c, t, o, i):
    return dict(c.execute(t.select().where(t.c.org == o, t.c.id == i)).mappings().one())


def add(c, t, **kw):
    i = kw.setdefault("id", uid())
    c.execute(t.insert().values(**kw))
    return i


def audit(c, o, u, action, subject, **data):
    return add(c, events, org=o, actor=u, action=action, subject=subject, details=data)


def change(c, t, o, i, **data):
    c.execute(t.update().where(t.c.org == o, t.c.id == i).values(**data))
