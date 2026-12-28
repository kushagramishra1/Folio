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
from sqlalchemy.exc import NoResultFound, IntegrityError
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

app = FastAPI(title="Folio", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:3126,http://127.0.0.1:3126").split(
        ","
    ),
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


@app.exception_handler(NoResultFound)
def missing(req, e):
    return JSONResponse({"detail": "Record not found"}, 404)


@app.exception_handler(IntegrityError)
def conflict(req, e):
    return JSONResponse({"detail": "Conflict. Refresh and retry."}, 409)


@api.get("/health")
def health():
    return {"status": "up"}


@api.get("/health/ready")
def ready():
    with d.engine.connect() as c:
        c.execute(d.jobs.select().limit(0))
    return {"database": "connected", "environment": "local" if d.local else "hosted"}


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
            d.change(c, d.clients, o, id, **body.model_dump())
        else:
            id = d.add(c, d.clients, org=o, **body.model_dump())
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
def role(body: Role, id: str = "", s=access):
    o, u = s
    criteria = units(body.required + "," + body.preferred)
    if len(criteria) > 80 or any(len(k) > 150 or not any(c.isalnum() for c in k) for k in criteria):
        raise HTTPException(422, "Use up to 80 named criteria, each under 151 characters")
    if body.state == "Open" and (
        not body.approved or not units(body.required + "," + body.preferred)
    ):
        raise HTTPException(422, "Approve at least one skill before opening")
    with d.engine.begin() as c:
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


def ingest(c, o, u, name, filename, data, vids, source="Upload"):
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
            original=storage.put(o, digest, data),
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
    if not 1 <= len(files) <= 100 or not 1 <= len(versions) <= 20:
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
def multi(body: Batch, idempotency_key: str = Header(min_length=1, max_length=120), s=access):
    o, u = s
    with d.engine.begin() as c:
        for doc in body.resume_version_ids:
            d.one(c, d.docs, o, doc)
        fp = hashlib.sha256(body.model_dump_json().encode()).hexdigest()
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
def review(id: str, body: Review, s=access):
    o, u = s
    with d.engine.begin() as c:
        a = d.one(c, d.apps, o, id)
        r = d.one(c, d.roles, o, a["role"])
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
def check(body: Text, pdf: bool = False, s=access):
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
    data["provider"] = providers.config(o)[1]
    data["shares"] = [
        dict(id=r["id"], expires=r["expires"])
        for r in d.rows(c, d.shares, o, d.shares.c.revoked == 0, d.shares.c.expires > d.now())
    ]
    return data


@api.get("/dashboard/overview")
def dashboard(s=access):
    with d.engine.connect() as c:
        return overview(c, s[0])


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
        d.audit(c, o, u, "Generated report", d.uid(), count=len(body.ids), anonymous=body.anonymous)
        return export(rows, body.format, "Folio | Role evidence")


@api.post("/demo")
def demo(reset: bool = False, u: str = Depends(__import__("auth").actor)):
    if not d.local or os.getenv("DEMO_MODE", "true") != "true":
        raise HTTPException(403, "Demo disabled")
    from demo import seed

    return seed(u, reset)


@api.get("/integrations/status")
def status(s=access):
    return {
        "inference": providers.config(s[0])[1],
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


app.include_router(api)
