import asyncio, json, datetime as dt
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func
from auth import scope
import db as d

router = APIRouter()


@router.get("/applications")
def applications(
    role: str = "",
    status: str = "",
    client: str = "",
    name: str = "",
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    s=Depends(scope),
):
    o = s[0]
    a = d.apps.c
    r = d.roles.c
    doc = d.docs.c
    query = (
        select(d.apps, doc.name)
        .select_from(d.apps)
        .join(d.roles, (a.role == r.id) & (a.org == r.org))
        .join(d.docs, (a.doc == doc.id) & (a.org == doc.org))
        .where(a.org == o)
    )
    if role:
        query = query.where(a.role == role)
    if client:
        query = query.where(r.client == client)
    if status:
        query = query.where(a.status == status)
    if name:
        query = query.where(doc.name.icontains(name, autoescape=True))
    with d.engine.connect() as c:
        return dict(
            total=c.scalar(select(func.count()).select_from(query.subquery())),
            items=[
                dict(r)
                for r in c.execute(
                    query.order_by(a.created.desc(), a.id).offset(offset).limit(limit)
                ).mappings()
            ],
        )


@router.get("/jobs/{id}/versions")
def versions(id: str, s=Depends(scope)):
    with d.engine.connect() as c:
        return d.rows(c, d.versions, s[0], d.versions.c.role == id)


@router.get("/screening/results/{id}")
def result(id: str, s=Depends(scope)):
    with d.engine.connect() as c:
        return d.one(c, d.results, s[0], id)


@router.get("/applications/{id}/history")
def history(id: str, s=Depends(scope)):
    with d.engine.connect() as c:
        d.one(c, d.apps, s[0], id)
        return d.rows(c, d.events, s[0], d.events.c.subject == id)


@router.get("/screening/batches/{id}/events")
def stream(id: str, s=Depends(scope)):
    with d.engine.connect() as c:
        d.one(c, d.jobs, s[0], id)

    async def emit():
        previous = None
        for _ in range(60):
            with d.engine.connect() as c:
                if not d.rows(
                    c, d.members, s[0], d.members.c.actor == s[1], d.members.c.access == "admin"
                ):
                    return
                row = d.one(c, d.jobs, s[0], id)
            if previous != row["updated"]:
                previous = row["updated"]
                yield (
                    "data: "
                    + json.dumps(
                        {k: row[k] for k in ["id", "stage", "updated", "attempt", "error"]}
                    )
                    + "\n\n"
                )
            if row["stage"] not in ("Queued", "Parsing", "Matching"):
                return
            await asyncio.sleep(1)

    return StreamingResponse(
        emit(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@router.get("/dashboard/analytics")
def analytics(client: str = "", role: str = "", source: str = "", s=Depends(scope)):
    with d.engine.connect() as c:
        o = s[0]
        roles = {
            r["id"]
            for r in d.rows(c, d.roles, o)
            if (not client or r["client"] == client) and (not role or r["id"] == role)
        }
        docs = dict(c.execute(select(d.docs.c.id, d.docs.c.source).where(d.docs.c.org == o)).all())
        apps = [
            a
            for a in d.rows(c, d.apps, o)
            if a["role"] in roles and (not source or docs[a["doc"]] == source)
        ]
        ids = {a["id"]: a["created"] for a in apps}
        from collections import Counter

        durations = {}
        for e in d.rows(c, d.events, o, d.events.c.action == "Decision"):
            if e["subject"] in ids and e["details"]["status"] == "Shortlisted":
                durations.setdefault(
                    e["subject"],
                    (
                        dt.datetime.fromisoformat(e["created"])
                        - dt.datetime.fromisoformat(ids[e["subject"]])
                    ).total_seconds(),
                )
        return dict(
            documents=len({a["doc"] for a in apps}),
            applications=len(apps),
            by_source=Counter(docs[a["doc"]] for a in apps),
            by_stage=Counter(a["status"] for a in apps),
            ever_shortlisted=len(durations),
            mean_seconds_to_first_shortlist=sum(durations.values()) / len(durations)
            if durations
            else None,
        )
