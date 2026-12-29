from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import secrets, datetime as dt
import db as d
from auth import scope, digest, actor

router = APIRouter()


class Share(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=100)
    hours: int = Field(ge=1, le=168, default=24)


@router.post("/shares")
def share(body: Share, s=Depends(scope)):
    o, u = s
    records = []
    role = None
    with d.engine.begin() as c:
        for i in dict.fromkeys(body.ids):
            a = d.one(c, d.apps, o, i)
            if a["status"] != "Shortlisted" or role and a["role"] != role:
                raise HTTPException(409, "Choose one role and shortlisted records only")
            role = a["role"]
            r = d.one(c, d.roles, o, role)
            res = d.rows(c, d.results, o, d.results.c.application == i)
            if not res or d.one(c, d.versions, o, res[-1]["version"])["number"] != r["version"]:
                raise HTTPException(409, "Rescreen stale evidence")
            report = res[-1]["report"]
            records.append(
                dict(
                    candidate="Candidate " + str(len(records) + 1),
                    role=r["title"],
                    version=r["version"],
                    documented=report["matched"],
                    missing=report["missing"],
                    coverage=report["overall"]["pct"],
                )
            )
        token = secrets.token_urlsafe(32)
        expires = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=body.hours)).isoformat()
        id = d.add(c, d.shares, org=o, token=digest(token), expires=expires, records=records)
        d.audit(c, o, u, "Shared shortlist", id, count=len(records))
        return dict(token=token, id=id, expires=expires)


@router.post("/shares/{id}/revoke")
def revoke(id: str, s=Depends(scope)):
    with d.engine.begin() as c:
        d.one(c, d.shares, s[0], id)
        d.change(c, d.shares, s[0], id, revoked=1)
        d.audit(c, *s, "Revoked share", id)
    return True


class Access(BaseModel):
    token: str


@router.post("/presentations")
def present(body: Access, u=Depends(actor)):
    t = d.shares.c
    with d.engine.begin() as c:
        entry = (
            c.execute(
                d.shares.select().where(
                    t.token == digest(body.token), t.revoked == 0, t.expires > d.now()
                )
            )
            .mappings()
            .one()
        )
        if not d.rows(c, d.members, entry["org"], d.members.c.actor == u):
            raise HTTPException(403, "Join the invited workspace first")
        d.audit(c, entry["org"], u, "Opened presentation", entry["id"])
        return entry["records"]
