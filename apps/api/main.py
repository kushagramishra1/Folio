import hmac, shutil, datetime as dt, httpx
from sqlalchemy import text as sql
from auth import member, allowed
import hashlib, os, json, zipfile
from typing import Literal
from fastapi import (
    FastAPI,
    APIRouter,
    Depends,
    UploadFile,
    Form,
    HTTPException,
    Request,
    Response,
    Header,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import NoResultFound, IntegrityError, SQLAlchemyError
import db as d
import queries, time
from collections import deque, defaultdict
import providers
import storage, sharing
import intake, team
from auth import scope, router as auth
from documents import validate
from sandbox import extract, Quarantined
from scoring import ats, units, description_skills
from reports import export

app = FastAPI(title="Folio", version="1.0", openapi_url="/openapi.json" if d.local else None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:3126,http://127.0.0.1:3126" if d.local else ""
    ).split(","),
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type", "X-Workspace", "Idempotency-Key"],
)
api = APIRouter(prefix="/api/v1")
api.include_router(auth)
api.include_router(queries.router)
api.include_router(sharing.router)
api.include_router(team.router)
access = Depends(scope)


attempts = defaultdict(deque)


@app.middleware("http")
async def secure(req: Request, call_next):
    if d.preview_without_db and req.url.path not in ("/api/health", "/api/v1/health"):
        return JSONResponse(
            {"detail": "Workspace services are disabled in this preview."},
            503,
            headers={"Cache-Control": "no-store"},
        )
    if (
        req.method == "POST"
        and req.client
        and req.url.path.endswith(("/session", "/presentations", "/accept"))
    ):
        key = (req.client.host, req.url.path)
        history = attempts[key]
        now = time.monotonic()
        while history and history[0] < now - 60:
            history.popleft()
        if len(history) >= 30:
            return JSONResponse(
                {"detail": "Try again in one minute"}, 429, headers={"Retry-After": "60"}
            )
        history.append(now)
    res = await call_next(req)
    res.headers.update(
        {
            "X-Request-ID": d.uid(),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        }
        if req.url.path.startswith("/api")
        else {}
    )
    return res


@app.exception_handler(SQLAlchemyError)
def database_error(req, exc):
    return JSONResponse({"detail": "Database unavailable. Please retry."}, 503)


@app.exception_handler(NoResultFound)
def missing(req, e):
    return JSONResponse({"detail": "Record not found"}, 404)


@app.exception_handler(IntegrityError)
def conflict(req, e):
    return JSONResponse({"detail": "Conflict. Refresh and retry."}, 409)


@app.head("/api/health")
@app.get("/api/health")
@api.get("/health")
def health():
    return {"status": "up"}


@app.head("/api/health/ready")
@app.get("/api/health/ready")
@api.get("/health/ready")
def ready():
    try:
        with d.engine.connect() as c:
            c.execute(d.jobs.select().limit(0))
            if not d.local and c.scalar(sql("select version_num from alembic_version")) != "003":
                raise ValueError()
    except Exception:
        raise HTTPException(503, "Not ready") from None
    return {"status": "ready"}


@app.exception_handler(httpx.HTTPError)
def unavailable(req, exc):
    return JSONResponse({"detail": "Storage unavailable. Retry shortly."}, 503)


@app.post("/api/internal/process-jobs")
def process(authorization: str = Header("")):
    secret = os.getenv("CRON_SECRET", "")
    if len(secret) < 32 or not hmac.compare_digest(
        authorization.encode(), ("Bearer " + secret).encode()
    ):
        raise HTTPException(401, "Invalid authorization")
    from worker import bounded

    result = bounded()
    if not d.local:
        cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).isoformat()
        with d.engine.connect() as c:
            expired = (
                c.execute(d.uploads.select().where(d.uploads.c.created < cutoff).limit(2))
                .mappings()
                .all()
            )
        for item in expired:
            storage.remove(item["org"], hashlib.sha256(item["id"].encode()).hexdigest(), "document")
            with d.engine.begin() as c:
                c.execute(d.uploads.delete().where(d.uploads.c.id == item["id"]))
    return result


class Client(BaseModel):
    name: str = Field(min_length=1, max_length=150, pattern=r"\S")
    details: dict[str, str] = {}
    archived: bool = False


@api.post("/clients")
def client(body: Client, id: str = "", s=access):
    o, u = s
    with d.engine.begin() as c:
        if id:
            d.one(c, d.clients, o, id)
            d.change(c, d.clients, o, id, **{**body.model_dump(), "archived": int(body.archived)})
        else:
            id = d.add(c, d.clients, org=o, **{**body.model_dump(), "archived": int(body.archived)})
        d.audit(c, o, u, "Saved client", id)
        return id


class Role(BaseModel):
    title: str = Field(min_length=1, max_length=150, pattern=r"\S")
    client: str
    required: str = Field(max_length=900)
    preferred: str = Field(default="", max_length=900)
    approved: bool
    details: dict[str, str] = {}
    state: Literal["Draft", "Open", "Paused", "Closed", "Archived"] = "Open"
    version: int = 0


@api.post("/jobs")
def role(body: Role, id: str = "", s=Depends(member)):
    o, u = s
    criteria = units(body.required + "," + body.preferred)
    if len(criteria) > 80 or any(len(k) > 150 or not any(c.isalnum() for c in k) for k in criteria):
        raise HTTPException(422, "Use up to 80 named criteria, each under 151 characters")
    if body.state == "Open" and (
        not body.approved or not units(body.required + "," + body.preferred)
    ):
        raise HTTPException(422, "Approve at least one skill before opening")
    with d.engine.begin() as c:
        allowed(c, s, [body.client], True)
        if d.one(c, d.clients, o, body.client)["archived"]:
            raise HTTPException(409, "Client archived")
        data = dict(
            title=body.title, state=body.state, details=body.details, version=body.version + 1
        )
        if id:
            r = d.roles.c
            if not c.execute(
                d.roles.update()
                .where(r.org == o, r.client == body.client, r.id == id, r.version == body.version)
                .values(**data)
            ).rowcount:
                raise HTTPException(409, "Role changed. Reload before editing.")
        else:
            data["version"] = 1
            id = d.add(c, d.roles, org=o, client=body.client, **data)
        vid = d.add(
            c, d.versions, org=o, role=id, number=data["version"], criteria=body.model_dump()
        )
        d.audit(c, o, u, "Saved criteria", id, version=vid)
        return id


def enqueue(c, o, u, doc, vids, key):
    fp = hashlib.sha256(json.dumps([doc, vids]).encode()).hexdigest()
    prior = d.rows(c, d.jobs, o, d.jobs.c.request_key == key)
    if prior:
        if fp != prior[0]["fingerprint"]:
            raise HTTPException(409, "Idempotency key reused")
        return prior[0]["id"]
    targets = []
    for vid in dict.fromkeys(vids):
        v = d.one(c, d.versions, o, vid)
        r = d.one(c, d.roles, o, v["role"])
        if (
            r["state"] != "Open"
            or v["number"] != r["version"]
            or d.one(c, d.clients, o, r["client"])["archived"]
        ):
            raise HTTPException(409, "Select current open roles")
        found = d.rows(c, d.apps, o, d.apps.c.role == r["id"], d.apps.c.doc == doc)
        aid = found[0]["id"] if found else d.add(c, d.apps, org=o, doc=doc, role=r["id"])
        if not d.rows(c, d.results, o, d.results.c.application == aid, d.results.c.version == vid):
            targets.append([aid, vid])
    if not targets:
        return None
    for existing in d.rows(
        c, d.jobs, o, d.jobs.c.doc == doc, d.jobs.c.stage.in_(["Queued", "Parsing", "Matching"])
    ):
        if existing["targets"] == targets:
            return existing["id"]
    bid = d.add(
        c,
        d.jobs,
        org=o,
        doc=doc,
        actor=u,
        stage="Queued",
        request_key=key,
        fingerprint=fp,
        targets=targets,
    )
    d.audit(c, o, u, "Queued screening", bid, count=len(targets))
    return bid


def ingest(c, o, u, name, filename, data, vids, source="Upload", stored=False):
    validate(filename, data)
    digest = hashlib.sha256(data).hexdigest()
    existing = d.rows(c, d.docs, o, d.docs.c.digest == digest)
    doc = (
        existing[0]["id"]
        if existing
        else d.add(
            c,
            d.docs,
            org=o,
            name=name,
            filename=filename,
            source=source,
            digest=digest,
            original=b"" if stored else storage.put(o, digest, data),
        )
    )
    if existing:
        d.audit(c, o, u, "Duplicate upload", doc)
    return dict(
        document=doc,
        duplicate=bool(existing),
        batch=enqueue(c, o, u, doc, vids, d.uid()) if vids else None,
    )


def checked(filename, data):
    try:
        validate(filename, data)
    except (ValueError, OSError, zipfile.BadZipFile, ImageError):
        raise HTTPException(422, "Unsupported, damaged or oversized file")


from PIL.Image import DecompressionBombError as ImageError


@api.post("/resumes/upload", status_code=202)
def upload(
    file: UploadFile,
    name: str = Form(min_length=1, max_length=150),
    versions: list[str] = Form([]),
    s=access,
):
    o, u = s
    data = file.file.read(1 + int(os.getenv("MAX_UPLOAD_SIZE_MB", "8")) * 1048576)
    checked(file.filename, data)
    with d.engine.begin() as c:
        return ingest(c, o, u, name, file.filename, data, versions)


class UploadOutcome(BaseModel):
    filename: str
    document: str | None = None
    batch: str | None = None
    duplicate: bool = False
    error: str | None = None


@api.post("/resumes/bulk-upload", status_code=202)
def bulk_upload(
    files: list[UploadFile], versions: list[str] = Form(...), s=access
) -> list[UploadOutcome]:
    if (
        not 1 <= len(files) <= min(100, int(os.getenv("MAX_BATCH_SIZE", "100")))
        or not 1 <= len(versions) <= 20
    ):
        raise HTTPException(422, "Choose 1–100 resumes and 1–20 roles")
    if sum(f.size or 0 for f in files) > 32 * 1024 * 1024:
        raise HTTPException(413, "Split this upload into groups under 32 MB")
    o, u = s
    with d.engine.connect() as c:
        for vid in set(versions):
            v = d.one(c, d.versions, o, vid)
            role = d.one(c, d.roles, o, v["role"])
            if (
                role["state"] != "Open"
                or role["version"] != v["number"]
                or d.one(c, d.clients, o, role["client"])["archived"]
            ):
                raise HTTPException(409, "A role changed. Refresh and select open roles.")
    outcomes = []
    for file in files:
        filename = (file.filename or "").replace(chr(92), "/").split("/")[-1]
        name = filename.rsplit(".", 1)[0].strip()
        try:
            if not name or len(name) > 150:
                raise HTTPException(422, "Use a file name between 1 and 150 characters")
            data = file.file.read(1 + int(os.getenv("MAX_UPLOAD_SIZE_MB", "8")) * 1048576)
            checked(filename, data)
            with d.engine.begin() as c:
                item = ingest(c, o, u, name, filename, data, versions)
            outcomes.append(UploadOutcome(filename=filename, **item))
        except HTTPException as exc:
            outcomes.append(UploadOutcome(filename=filename, error=str(exc.detail)))
        except (IntegrityError, NoResultFound):
            outcomes.append(
                UploadOutcome(filename=filename, error="Record changed. Refresh and retry.")
            )
        except (OSError, ValueError):
            outcomes.append(
                UploadOutcome(
                    filename=filename, error="Could not read this file. Check format and retry."
                )
            )
    return outcomes


@api.post("/integrations/csv")
def import_csv(body: intake.Mapping, s=access):
    records = intake.preview(body)
    with d.engine.begin() as c:
        for vid in body.versions:
            d.one(c, d.versions, s[0], vid)
        for row in records:
            text = row.pop("resume")
            if body.confirm and not row["error"]:
                row.update(
                    ingest(c, *s, row["name"], "record.txt", text.encode(), body.versions, "CSV")
                )
    return records


class Batch(BaseModel):
    resume_version_ids: list[str] = Field(min_length=1, max_length=100)
    role_version_ids: list[str] = Field(min_length=1, max_length=20)


@api.post("/screening/multi-role", status_code=202)
def multi(
    body: Batch, idempotency_key: str = Header(min_length=1, max_length=120), s=Depends(member)
):
    o, u = s
    with d.engine.begin() as c:
        if len(body.resume_version_ids) > int(os.getenv("MAX_BATCH_SIZE", "100")):
            raise HTTPException(422, "Batch size limit exceeded")
        authorize_versions(c, s, body.role_version_ids)
        for doc in body.resume_version_ids:
            d.one(c, d.docs, o, doc)
            if d.rows(c, d.members, o, d.members.c.actor == u)[0]["access"] != "admin":
                assigned = {
                    x["client"] for x in d.rows(c, d.assignments, o, d.assignments.c.actor == u)
                }
                if not any(
                    d.one(c, d.roles, o, x["role"])["client"] in assigned
                    for x in d.rows(c, d.apps, o, d.apps.c.doc == doc)
                ):
                    raise HTTPException(403, "Document access required")
        fp = hashlib.sha256((u + body.model_dump_json()).encode()).hexdigest()
        previous = d.rows(
            c,
            d.events,
            o,
            d.events.c.action == "Batch requested",
            d.events.c.subject == idempotency_key,
        )
        if previous:
            if previous[0]["details"]["fp"] != fp:
                raise HTTPException(409, "Idempotency key reused")
            return previous[0]["details"]["response"]
        batches = [
            enqueue(c, o, u, doc, body.role_version_ids, idempotency_key + ":" + str(i))
            for i, doc in enumerate(body.resume_version_ids)
        ]
        active = list(dict.fromkeys(x for x in batches if x))
        count = sum(len(d.one(c, d.jobs, o, i)["targets"]) for i in active)
        response = {
            "batches": batches,
            "batch_id": active[0] if active else None,
            "accepted_applications": count,
            "duplicates": len(body.resume_version_ids) * len(body.role_version_ids) - count,
            "warnings": [],
            "progress_urls": ["/api/v1/screening/batches/" + i for i in active],
        }
        d.audit(c, o, u, "Batch requested", idempotency_key, fp=fp, response=response)
        return response


@api.post("/screening/jobs/{id}")
def control(id: str, action: Literal["retry", "cancel"], s=access):
    o, u = s
    with d.engine.begin() as c:
        stage = d.one(c, d.jobs, o, id)["stage"]
        if stage not in (
            ["Failed", "Cancelled"] if action == "retry" else ["Queued", "Parsing", "Matching"]
        ):
            raise HTTPException(409, "Stage changed")
        allowed = (
            ["Failed", "Cancelled"] if action == "retry" else ["Queued", "Parsing", "Matching"]
        )
        updated = c.execute(
            d.jobs.update()
            .where(d.jobs.c.org == o, d.jobs.c.id == id, d.jobs.c.stage.in_(allowed))
            .values(stage="Queued" if action == "retry" else "Cancelled", error="", updated=d.now())
        )
        if not updated.rowcount:
            raise HTTPException(409, "Processing finished. Refresh to see the result.")
        d.audit(c, o, u, action, id)


@api.post("/screening/jobs/{id}/retry")
def retry(id: str, s=access):
    return control(id, "retry", s)


@api.post("/screening/jobs/{id}/cancel")
def cancel(id: str, s=access):
    return control(id, "cancel", s)


@api.get("/screening/jobs/{id}")
@api.get("/screening/batches/{id}")
def progress(id: str, s=access):
    with d.engine.connect() as c:
        return d.one(c, d.jobs, s[0], id)


@api.get("/resumes/{id}/download")
def download(id: str, s=access):
    with d.engine.begin() as c:
        doc = d.one(c, d.docs, s[0], id)
        if not doc["extraction"] or (not d.local and doc["extraction"].get("scan") != "Cleared"):
            raise HTTPException(409, "Original pending clearance")
        d.audit(c, *s, "Downloaded original", id)
        if not d.local:
            from fastapi.responses import RedirectResponse

            return RedirectResponse(storage.sign(s[0], doc["digest"]), 303)
        return Response(
            storage.get(doc),
            media_type="application/octet-stream",
            headers={"Content-Disposition": 'attachment; filename="resume"'},
        )


class Review(BaseModel):
    revision: int
    action: Literal[
        "Decision", "Note", "Correction", "Interview", "Feedback", "Question", "Cancel interview"
    ]
    status: Literal[
        "New", "Shortlisted", "On hold", "Needs review", "Interview", "Offer", "Closed"
    ] = "New"
    reason: str = Field(min_length=1, max_length=2500, pattern=r"\S")
    notes: str = Field(default="", max_length=4000)
    result: str = ""


@api.post("/applications/{id}")
def review(id: str, body: Review, s=Depends(member)):
    o, u = s
    with d.engine.begin() as c:
        a = d.one(c, d.apps, o, id)
        r = d.one(c, d.roles, o, a["role"])
        allowed(c, s, [r["client"]], body.action in ("Decision", "Correction"))
        x = d.apps.c
        values = dict(revision=a["revision"] + 1)
        details = body.model_dump(exclude={"action"})
        if body.action == "Decision":
            res = d.one(c, d.results, o, body.result)
            if res["application"] != id:
                raise HTTPException(409, "Wrong application")
            v = d.one(c, d.versions, o, res["version"])
            if v["number"] != r["version"]:
                raise HTTPException(409, "Rescreen before changing decision")
            values["status"] = body.status
            details.update(
                previous=a["status"],
                role=r["title"],
                client=r["client"],
                version=v["number"],
                snapshot=res["report"],
            )
        if not c.execute(
            d.apps.update()
            .where(x.org == o, x.id == id, x.revision == body.revision)
            .values(**values)
        ).rowcount:
            raise HTTPException(409, "Review changed. Refresh.")
        return d.audit(c, o, u, body.action, id, **details)


class Text(BaseModel):
    text: str = Field(max_length=100000)


@api.post("/ats/check-text")
def check(body: Text, pdf: bool = False, s=Depends(member)):
    report = ats(body.text)
    if pdf:
        return export(
            [
                ["Quick text check v1", report["quick"]["total"]],
                *[[r["name"], r["points"], r["max"]] for r in report["quick"]["checks"]],
            ],
            "pdf",
            "Folio ATS estimate",
        )
    return report


@api.post("/ats/check")
def checkfile(file: UploadFile, s=access):
    data = file.file.read(8388609)
    checked(file.filename, data)
    try:
        return extract(file.filename, data)
    except Quarantined as e:
        raise HTTPException(503, str(e))
    except Exception:
        raise HTTPException(422, "Unable to read file. Check protection or damage.")


def overview(c, o):
    data = {
        t.name: d.rows(c, t, o)
        for t in [d.clients, d.roles, d.versions, d.apps, d.results, d.jobs, d.events, d.members]
    }
    data["documents"] = [
        dict(r)
        for r in c.execute(
            d.docs.select()
            .with_only_columns(*[col for col in d.docs.c if col.name not in ["original", "digest"]])
            .where(d.docs.c.org == o)
        ).mappings()
    ]
    data["text_only"] = text_only()
    data["demo_enabled"] = demo_enabled()
    data["provider"] = providers.config(o)[1]
    data["shares"] = [
        dict(id=r["id"], expires=r["expires"])
        for r in d.rows(c, d.shares, o, d.shares.c.revoked == 0, d.shares.c.expires > d.now())
    ]
    return data


@api.get("/dashboard/overview")
def dashboard(s=Depends(member)):
    o, u = s
    with d.engine.connect() as c:
        membership = d.rows(c, d.members, o, d.members.c.actor == u)[0]
        if membership["access"] == "admin":
            return overview(c, o)
        ids = (
            {row["client"] for row in d.rows(c, d.assignments, o, d.assignments.c.actor == u)}
            if membership["access"] in ("recruiter", "hiring_manager")
            else set()
        )
        clients = d.rows(c, d.clients, o, d.clients.c.id.in_(ids))
        roles = d.rows(c, d.roles, o, d.roles.c.client.in_(ids))
        role_ids = [r["id"] for r in roles]
        apps = d.rows(c, d.apps, o, d.apps.c.role.in_(role_ids))
        app_ids = {row["id"] for row in apps}
        docs = [
            {k: v for k, v in row.items() if k not in ("original", "digest")}
            for row in d.rows(c, d.docs, o, d.docs.c.id.in_({r["doc"] for r in apps}))
        ]
        jobs = [
            {
                **row,
                "targets": [pair for pair in row["targets"] if pair[0] in app_ids],
                "request_key": "",
                "fingerprint": "",
            }
            for row in d.rows(c, d.jobs, o, d.jobs.c.doc.in_([doc["id"] for doc in docs]))
            if any(pair[0] in app_ids for pair in row["targets"])
        ]
        return dict(
            clients=clients,
            roles=roles,
            versions=d.rows(c, d.versions, o, d.versions.c.role.in_(role_ids)),
            applications=apps,
            documents=docs,
            results=d.rows(c, d.results, o, d.results.c.application.in_(app_ids)),
            jobs=jobs,
            events=d.rows(
                c,
                d.events,
                o,
                d.events.c.subject.in_(app_ids),
                d.events.c.action.in_(
                    [
                        "Note",
                        "Decision",
                        "Interview",
                        "Question",
                        "Feedback",
                        "Correction",
                        "Screened",
                    ]
                ),
            ),
            members=[membership],
            shares=[],
            provider=providers.config(o)[1],
            demo_enabled=demo_enabled(),
            text_only=text_only(),
        )


class Report(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=1000)
    format: Literal["pdf", "csv", "xlsx"]
    anonymous: bool = True


@api.post("/reports/generate")
def report(body: Report, s=access):
    o, u = s
    with d.engine.begin() as c:
        rows = [
            [
                "Candidate",
                "Client",
                "Role",
                "Status",
                "Version",
                "Coverage %",
                "Documented",
                "Missing",
                "Quick ATS",
                "Created UTC",
            ]
        ]
        for i in body.ids:
            a = d.one(c, d.apps, o, i)
            doc = d.one(c, d.docs, o, a["doc"])
            r = d.one(c, d.roles, o, a["role"])
            results = d.rows(c, d.results, o, d.results.c.application == i)
            if not results:
                raise HTTPException(409, "Wait for screening to complete")
            v = d.one(c, d.versions, o, results[-1]["version"])
            rep = results[-1]["report"]
            rows.append(
                [
                    doc["id"][:8] if body.anonymous else doc["name"],
                    d.one(c, d.clients, o, r["client"])["name"],
                    v["criteria"]["title"],
                    a["status"],
                    v["number"],
                    rep["overall"]["pct"] if rep["overall"]["pct"] is not None else "Needs review",
                    ", ".join(rep["matched"]),
                    ", ".join(rep["missing"]),
                    doc["extraction"]["ats"]["quick"]["total"],
                    d.now(),
                ]
            )
        report_id = d.uid()
        d.audit(
            c, o, u, "Generated report", report_id, count=len(body.ids), anonymous=body.anonymous
        )
    response = export(rows, body.format, "Folio | Role evidence")
    if not d.local:
        digest = hashlib.sha256(response.body).hexdigest()
        storage.put(o, digest, response.body, "report")
        with d.engine.begin() as c:
            d.add(c, d.artifacts, id=report_id, org=o, actor=u, format=body.format, digest=digest)
    return response


@api.get("/reports/{id}/link")
def report_link(id: str, s=access):
    with d.engine.connect() as c:
        artifact = d.one(c, d.artifacts, s[0], id)
    return storage.sign(s[0], artifact["digest"], kind="report")


def text_only():
    return (
        not d.local
        and not os.getenv("CLAMSCAN_PATH")
        and (os.getenv("ALLOW_UNSCANNED_EXTRACTION") != "true")
    )


def demo_enabled():
    return os.getenv("DEMO_MODE", "true" if d.local else "false") == "true"


@api.post("/demo")
def demo(reset: bool = False, u: str = Depends(__import__("auth").actor)):
    if not demo_enabled():
        raise HTTPException(403, "Demo disabled")
    from demo import seed

    return seed(u, reset)


@api.get("/integrations/status")
def status(s=access):
    return {
        "inference": providers.config(s[0])[1],
        "database": ready()["status"],
        "migration": "003" if not d.local else "local",
        "auth": bool(os.getenv("SUPABASE_URL")),
        "fallback": providers.config(s[0], os.getenv("AI_FALLBACK_PROVIDER"))[1]
        if os.getenv("AI_FALLBACK_PROVIDER")
        else "Disabled",
        "storage": storage.healthy() if not d.local else "local",
        "processor": len(os.getenv("CRON_SECRET", "")) >= 32,
        "ocr": bool(
            os.getenv("OCR_ENABLED") == "true"
            and shutil.which(os.getenv("TESSERACT_PATH") or "tesseract")
        ),
        "vendors": {
            k: "Not implemented"
            for k in (
                "Greenhouse",
                "Lever",
                "Zoho Recruit",
                "Workable",
                "Outlook",
                "Google Calendar",
                "SMTP",
            )
        },
    }


@api.post("/integrations/ai/check/{provider}")
async def check_ai(provider: Literal["groq", "gemini"], s=access):
    """Admin-only, fixed synthetic sample. No caller-supplied candidate data."""
    org, user = s
    if not providers.config(org, provider)[0]:
        raise HTTPException(403, "Provider unavailable for this workspace")
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=1)).isoformat()
    with d.engine.begin() as c:
        c.execute(
            d.organizations.select().where(d.organizations.c.id == org).with_for_update()
        ).one()
        release = os.getenv("VERCEL_GIT_COMMIT_SHA") or "local"
        checks = d.rows(
            c,
            d.events,
            org,
            d.events.c.action == "Checked AI provider",
            d.events.c.subject == provider,
            d.events.c.created >= cutoff,
        )
        # Permit one retest after a release, with a hard ceiling across deployments.
        if len(checks) >= 2 or any(row["details"].get("release") == release for row in checks):
            raise HTTPException(429, "Provider already checked. Retry in one hour.")
        d.audit(c, org, user, "Checked AI provider", provider, release=release)
    result = await providers.generate(
        org,
        "Synthetic Applicant\nSkills: Next JS, React, SQL\nBuilt a dashboard with React.",
        "resume",
        check_provider=provider,
    )
    return {"provider": result["metrics"]["provider"], "summary": result["summary"]}


@api.post("/jobs/analyze-description")
async def analyze(body: providers.Input, s=access):
    try:
        output = await providers.generate(s[0], body.text)
        output["method"] = "Model suggestions"
    except HTTPException as exc:
        if exc.status_code not in (429, 502, 503):
            raise
        output = {
            "method": "Local skill scan",
            "unavailable": exc.detail,
            "passages": description_skills(body.text),
            "metrics": {"provider": "dictionary", "version": 1},
        }
    with d.engine.begin() as c:
        d.audit(c, *s, "Analyzed description", d.uid(), **output["metrics"])
    return output


class Ticket(BaseModel):
    filename: str = Field(min_length=1, max_length=150, pattern=r"^[^/\\\x00-\x1f]+\.[a-zA-Z0-9]+$")
    size: int = Field(gt=0, le=int(os.getenv("MAX_UPLOAD_SIZE_MB", "8")) * 1048576)
    versions: list[str] = Field(min_length=1, max_length=20)


def authorize_versions(c, s, versions):
    roles = [d.one(c, d.roles, s[0], d.one(c, d.versions, s[0], v)["role"]) for v in versions]
    allowed(c, s, [r["client"] for r in roles], True)


@api.post("/uploads")
def ticket(body: Ticket, s=Depends(member)):
    if d.local or body.filename.lower().rsplit(".", 1)[-1] not in (
        "pdf",
        "docx",
        "txt",
        "jpg",
        "jpeg",
        "png",
    ):
        raise HTTPException(422, "Unsupported upload")
    with d.engine.begin() as c:
        authorize_versions(c, s, body.versions)
        i = d.add(c, d.uploads, org=s[0], actor=s[1], **body.model_dump())
    return dict(
        id=i, url=storage.sign(s[0], hashlib.sha256(i.encode()).hexdigest(), True, "document")
    )


@api.post("/uploads/{id}/complete", status_code=202)
def complete(id: str, s=Depends(member)):
    o, u = s
    with d.engine.connect() as c:
        t = d.one(c, d.uploads, o, id)
        if t["actor"] != u or d.local:
            raise HTTPException(403, "Upload owner required")
        authorize_versions(c, s, t["versions"])
        if t["receipt"]:
            return t["receipt"]
        if dt.datetime.fromisoformat(t["created"]) + dt.timedelta(hours=2) < dt.datetime.now(
            dt.timezone.utc
        ):
            raise HTTPException(410, "Upload expired")
    key = hashlib.sha256(id.encode()).hexdigest()
    data = storage.fetch(o, key, "document")
    if len(data) != t["size"]:
        raise HTTPException(422, "Size mismatch")
    filename = t["filename"]
    checked(filename, data)
    storage.put(o, hashlib.sha256(data).hexdigest(), data)
    with d.engine.begin() as c:
        locked = (
            c.execute(
                d.uploads.select()
                .where(d.uploads.c.id == id, d.uploads.c.org == o)
                .with_for_update()
            )
            .mappings()
            .one()
        )
        if locked["receipt"]:
            return locked["receipt"]
        authorize_versions(c, s, t["versions"])
        result = dict(
            filename=filename,
            **ingest(
                c, o, u, filename.rsplit(".", 1)[0], filename, data, t["versions"], stored=True
            ),
        )
        d.change(c, d.uploads, o, id, receipt=result)
    return result


@api.post("/resumes/{id}/delete-original")
def delete_original(id: str, s=access):
    if d.local:
        raise HTTPException(409, "Available only for private Storage")
    with d.engine.begin() as c:
        doc = d.one(c, d.docs, s[0], id)
        if d.rows(
            c,
            d.jobs,
            s[0],
            d.jobs.c.doc == id,
            d.jobs.c.stage.in_(["Queued", "Parsing", "Matching"]),
        ):
            raise HTTPException(409, "Wait for screening to finish")
        if doc["original"]:
            raise HTTPException(409, "Migrate the legacy original first")
        storage.remove(s[0], doc["digest"], "resume")
        d.audit(c, *s, "Deleted original", id)
    return True


@api.post("/organization/settings")
def organization_settings(body: dict[str, str], s=access):
    with d.engine.begin() as c:
        rows = d.rows(c, d.settings, s[0])
        if rows:
            d.change(c, d.settings, s[0], rows[0]["id"], preferences=body)
        else:
            d.add(c, d.settings, org=s[0], preferences=body)
        d.audit(c, *s, "Updated preferences", s[0])
    return True


@api.get("/organization/settings")
def read_settings(s=access):
    with d.engine.connect() as c:
        rows = d.rows(c, d.settings, s[0])
        return rows[0]["preferences"] if rows else {}


app.include_router(api)
