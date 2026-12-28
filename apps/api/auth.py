import hashlib, hmac, secrets, re, datetime as dt, os
import jwt, httpx
from fastapi import APIRouter, HTTPException, Header, Depends
from pydantic import BaseModel, Field
import db as d

router = APIRouter()
supabase = os.getenv("SUPABASE_URL", "").rstrip("/")
if not d.local and not supabase:
    raise RuntimeError("Configure SUPABASE_URL")
keys = jwt.PyJWKClient(supabase + "/auth/v1/.well-known/jwks.json") if supabase else None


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
    if not token:
        raise HTTPException(401, "Sign in")
    if keys:
        try:
            key = keys.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                key.key,
                algorithms=["RS256", "ES256"],
                issuer=supabase + "/auth/v1",
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )["sub"]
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
    with d.engine.connect() as c:
        return dict(
            id=u,
            organizations=[
                dict(r)
                for r in c.execute(
                    d.organizations.select()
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
        r = httpx.post(
            supabase + "/auth/v1/" + ("signup" if signup else "token?grant_type=password"),
            headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]},
            json=body.model_dump(),
            timeout=12,
        )
        if not r.is_success:
            raise HTTPException(401, "Check credentials and email verification")
        return {"token": r.json().get("access_token")}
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
        httpx.post(
            supabase + "/auth/v1/logout",
            headers={
                "apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"],
                "Authorization": authorization,
            },
        ).raise_for_status()
    else:
        with d.engine.begin() as c:
            c.execute(
                d.sessions.delete().where(
                    d.sessions.c.id == digest(authorization.removeprefix("Bearer "))
                )
            )
    return True
