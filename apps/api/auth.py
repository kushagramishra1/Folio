import hashlib, hmac, secrets, re, datetime as dt, os
import jwt
from fastapi import APIRouter, HTTPException, Header, Depends
from pydantic import BaseModel, Field
import db as d

router = APIRouter()
supabase = os.getenv("SUPABASE_URL", "").rstrip("/")
if not d.local and not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", supabase):
    raise RuntimeError("Configure SUPABASE_URL")
keys = jwt.PyJWKClient(supabase + "/auth/v1/.well-known/jwks.json", timeout=6) if supabase else None


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=256)


class Workspace(BaseModel):
    name: str = Field(min_length=1, max_length=120, pattern=r"\S")


def digest(v):
    return hashlib.sha256(v.encode()).hexdigest()


def password(v, salt):
    return hashlib.scrypt(v.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()


def actor(authorization: str = Header("")):
    token = authorization.removeprefix("Bearer ")
    if not token or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in")
    if keys:
        try:
            key = keys.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key.key,
                algorithms=["RS256", "ES256"],
                issuer=supabase + "/auth/v1",
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )
            if (
                claims.get("is_anonymous")
                or claims.get("role") != "authenticated"
                or not claims.get("email")
            ):
                raise HTTPException(401, "Verified email account required")
            return claims["sub"]
        except jwt.PyJWTError:
            raise HTTPException(401, "Invalid session")
    with d.engine.connect() as c:
        u = c.scalar(
            d.sessions.select()
            .with_only_columns(d.sessions.c.actor)
            .where(d.sessions.c.id == digest(token), d.sessions.c.expires > d.now())
        )
    if not u:
        raise HTTPException(401, "Session expired")
    return u


def scope(x_workspace: str = Header(), u: str = Depends(actor)):
    with d.engine.connect() as c:
        m = d.rows(c, d.members, x_workspace, d.members.c.actor == u)
    if not m or m[0]["access"] != "admin":
        raise HTTPException(403, "Workspace admin access required")
    return x_workspace, u


def workspace(c, name, u):
    o = d.add(c, d.organizations, name=name)
    d.add(c, d.members, org=o, actor=u, access="admin")
    d.audit(c, o, u, "Created workspace", o)
    return o


@router.get("/auth/me")
def me(u: str = Depends(actor)):
    with d.engine.begin() as c:
        if keys:
            from sqlalchemy.dialects.postgresql import insert

            created = c.execute(
                insert(d.profiles).values(id=u).on_conflict_do_nothing().returning(d.profiles.c.id)
            ).scalar()
            if created and not c.scalar(d.members.select().where(d.members.c.actor == u)):
                workspace(c, "My workspace", u)
        return dict(
            display_name=c.scalar(
                d.profiles.select()
                .with_only_columns(d.profiles.c.display_name)
                .where(d.profiles.c.id == u)
            )
            or "",
            id=u,
            organizations=[
                dict(r)
                for r in c.execute(
                    d.organizations.select()
                    .add_columns(d.members.c.access)
                    .join(d.members, d.members.c.org == d.organizations.c.id)
                    .where(d.members.c.actor == u)
                ).mappings()
            ],
        )


@router.post("/organizations")
def create(body: Workspace, u: str = Depends(actor)):
    with d.engine.begin() as c:
        return workspace(c, body.name, u)


@router.post("/auth/session")
def login(body: Credentials, signup: bool = False):
    email = body.email.lower().strip()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Invalid email")
    if keys:
        raise HTTPException(400, "Use Supabase Auth")
    with d.engine.begin() as c:
        row = c.execute(d.users.select().where(d.users.c.email == email)).mappings().first()
        if signup:
            if row:
                raise HTTPException(409, "Email already registered")
            salt = secrets.token_hex(16)
            u = d.add(c, d.users, email=email, password=salt + ":" + password(body.password, salt))
            workspace(c, "My workspace", u)
        else:
            salt, pw = row["password"].split(":") if row else ("", "")
            if not hmac.compare_digest(password(body.password, salt), pw):
                raise HTTPException(401, "Check credentials")
            u = row["id"]
        token = secrets.token_urlsafe(32)
        d.add(
            c,
            d.sessions,
            id=digest(token),
            actor=u,
            expires=(dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=8)).isoformat(),
        )
        return dict(token=token)


@router.post("/auth/logout")
def logout(authorization: str = Header(), u: str = Depends(actor)):
    if keys:
        raise HTTPException(400, "Use Supabase Auth")
    else:
        with d.engine.begin() as c:
            c.execute(
                d.sessions.delete().where(
                    d.sessions.c.id == digest(authorization.removeprefix("Bearer "))
                )
            )
    return True


@router.post("/auth/profile")
def profile(body: Workspace, u=Depends(actor)):
    with d.engine.begin() as c:
        if not c.execute(
            d.profiles.update().where(d.profiles.c.id == u).values(display_name=body.name)
        ).rowcount:
            d.add(c, d.profiles, id=u, display_name=body.name)
    return True


def member(x_workspace: str = Header(), u: str = Depends(actor)):
    with d.engine.connect() as c:
        rows = d.rows(c, d.members, x_workspace, d.members.c.actor == u)
        if not rows:
            raise HTTPException(403, "Membership required")
    return x_workspace, u


def allowed(c, s, clients, write=False):
    o, u = s
    m = d.rows(c, d.members, o, d.members.c.actor == u)
    role = m[0]["access"] if m else ""
    if role == "admin":
        return
    assigned = {a["client"] for a in d.rows(c, d.assignments, o, d.assignments.c.actor == u)}
    if (
        not clients
        or role not in (["recruiter"] if write else ["recruiter", "hiring_manager"])
        or not set(clients) <= assigned
    ):
        raise HTTPException(403, "Client assignment required")
