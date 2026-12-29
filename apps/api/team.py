from typing import Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException
import datetime as dt, secrets
from auth import actor, scope, digest
import db as d

router = APIRouter()


class Invite(BaseModel):
    access: Literal["admin", "recruiter", "hiring_manager", "client_viewer"] = "admin"
    clients: list[str] = Field(default_factory=list, max_length=100)
    actor_id: str = Field(min_length=36, max_length=36)


class Accept(BaseModel):
    token: str = Field(min_length=30, max_length=150)


@router.post("/invitations")
def invite(body: Invite, s=Depends(scope)):
    if body.actor_id == s[1]:
        raise HTTPException(409, "Already a member")
    with d.engine.begin() as c:
        for i in body.clients:
            d.one(c, d.clients, s[0], i)
        secret = secrets.token_urlsafe(32)
        expires = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=24)).isoformat()
        d.audit(
            c,
            *s,
            "Admin invitation",
            digest(secret),
            recipient=body.actor_id,
            access=body.access,
            clients=body.clients,
            expires=expires,
        )
        return {"token": secret, "expires": expires}


@router.post("/invitations/accept")
def accept(body: Accept, u=Depends(actor)):
    with d.engine.begin() as c:
        e = d.events.c
        inv = (
            c.execute(
                d.events.select().where(
                    e.action == "Admin invitation", e.subject == digest(body.token)
                )
            )
            .mappings()
            .one()
        )
        if inv["details"]["recipient"] != u or inv["details"]["expires"] <= d.now():
            raise HTTPException(403, "Expired or wrong account")
        o = inv["org"]
        if d.rows(c, d.events, o, e.subject == inv["id"], e.action == "Accepted invitation"):
            raise HTTPException(409, "Already used")
        d.add(c, d.members, org=o, actor=u, access=inv["details"].get("access", "admin"))
        for i in set(inv["details"].get("clients", [])):
            d.add(c, d.assignments, org=o, actor=u, client=i)
        d.audit(c, o, u, "Accepted invitation", inv["id"])
        return o
