from test_flow import api as api, setup, ok, signin
from fastapi.testclient import TestClient
from main import app
from worker import pending
import db as d
import httpx, asyncio
import providers


def test_cron(api, monkeypatch):
    vid = setup(api)[0]
    ok(
        api.post(
            "resumes/upload",
            files={"file": ("demo.txt", b"Sam Example skills: Next JS, React")},
            data={"name": "Sam", "versions": [vid]},
        )
    )
    monkeypatch.setenv("CRON_SECRET", "x" * 40)
    with TestClient(app) as root:
        path = "/api/internal/process-jobs"
        assert root.post(path).status_code == 401
        assert root.post(path, headers={"Authorization": "Bearer wrong"}).status_code == 401
        assert root.get("/api/health").status_code == 200
        assert (
            ok(root.post(path, headers={"Authorization": "Bearer " + "x" * 40}))["processed"] == 1
        )
        assert not pending()


def test_assignment(api):
    setup(api)
    org = api.headers["x-workspace"]
    cid = ok(api.get("dashboard/overview"))["clients"][0]["id"]
    ok(api.post("clients", json={"name": "Restricted"}))
    signin(api, email="recruiter@example.com")
    actor = ok(api.get("auth/me"))["id"]
    with d.engine.begin() as c:
        d.add(c, d.members, org=org, actor=actor, access="recruiter")
        d.add(c, d.assignments, org=org, actor=actor, client=cid)
    api.headers["x-workspace"] = org
    assert [x["id"] for x in ok(api.get("dashboard/overview"))["clients"]] == [cid]
    assert api.get("integrations/status").status_code == 403
    assert api.post("clients", json={"name": "Other"}).status_code == 403


def test_fallback(monkeypatch):
    monkeypatch.setenv("AI_PRIMARY_PROVIDER", "groq")
    monkeypatch.setenv("AI_FALLBACK_PROVIDER", "gemini")
    monkeypatch.setenv("AI_APPROVED_ORGS", "example")
    for provider in ["GROQ", "GEMINI"]:
        monkeypatch.setenv(provider + "_MODEL", "test")
        monkeypatch.setenv(provider + "_API_KEY", "fake")

    def reply(req):
        if req.url.host == "api.groq.com":
            return httpx.Response(429)
        return httpx.Response(
            200,
            json={
                "candidates": [{"content": {"parts": [{"text": '{"passages":[]}'}]}}],
                "usageMetadata": {"totalTokenCount": 17},
            },
        )

    result = asyncio.run(
        providers.generate("example", "demo", transport=httpx.MockTransport(reply))
    )
    assert result["metrics"]["provider"] == "gemini"
    assert result["metrics"]["tokens"] == 17


def test_signed_upload(api, monkeypatch):
    import storage

    versions = setup(api)
    monkeypatch.setattr(d, "local", False)
    objects = {}

    def put(org, digest, data):
        objects[org, digest] = data
        return b""

    monkeypatch.setattr(storage, "put", put)
    monkeypatch.setattr(storage, "sign", lambda org, digest, *args: "signed/" + digest)
    data = b"Sam Example skills React, SQL"
    monkeypatch.setattr(storage, "fetch", lambda *args: data)
    body = dict(filename="sam.txt", versions=versions, size=len(data))
    ticket = ok(api.post("uploads", json=body))
    path = "uploads/" + ticket["id"] + "/complete"
    receipt = ok(api.post(path))
    assert receipt == ok(api.post(path)) and len(objects) == 1 and len(pending()) == 1
    assert api.post("uploads", json={**body, "filename": "../other.txt"}).status_code == 422
    signin(api, email="other@example.com")
    assert api.post(path).status_code == 404


def test_signed_identity(monkeypatch):
    import auth, time, jwt, pytest
    from types import SimpleNamespace
    from fastapi import HTTPException
    from cryptography.hazmat.primitives.asymmetric import ec

    private = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(
        auth,
        "keys",
        SimpleNamespace(
            get_signing_key_from_jwt=lambda token: SimpleNamespace(key=private.public_key())
        ),
    )
    claims = dict(
        session_id=d.uid(),
        iss=auth.supabase + "/auth/v1",
        aud="authenticated",
        role="authenticated",
        sub=d.uid(),
        email="test@example.com",
        exp=int(time.time()) + 120,
    )

    def verify(**overrides):
        return auth.actor(
            "Bearer " + jwt.encode({**claims, **overrides}, private, algorithm="ES256")
        )

    monkeypatch.setattr(auth, "verified_session", lambda _: False)
    with pytest.raises(HTTPException):
        verify()
    monkeypatch.setattr(auth, "verified_session", lambda _: True)
    assert verify() == claims["sub"]
    for invalid in [
        dict(iss="other"),
        dict(exp=0),
        dict(aud="other"),
        dict(is_anonymous=True),
        dict(role="anon"),
    ]:
        with pytest.raises(HTTPException):
            verify(**invalid)


def test_profile_and_settings(api):
    setup(api)
    ok(api.post("auth/profile", json={"name": "Test recruiter"}))
    assert ok(api.get("auth/me"))["display_name"] == "Test recruiter"
    ok(api.post("organization/settings", json={"region": "test"}))
    assert ok(api.get("organization/settings")) == {"region": "test"}
    signin(api, email="different@example.com")
    assert not ok(api.get("organization/settings"))


def test_provisioning(api):
    from auth import provision

    u = d.uid()
    with d.engine.begin() as c:
        other = d.add(c, d.organizations, name="Same label")
        provision(
            c,
            u,
            {
                "organization_name": "Same label",
                "full_name": "Test User",
                "org": other,
                "access": "admin",
            },
        )
        provision(c, u, {"organization_name": "Different"})
        rows = c.execute(d.members.select().where(d.members.c.actor == u)).mappings().all()
        assert len(rows) == 1 and rows[0]["org"] != other
        assert (
            c.scalar(
                d.profiles.select()
                .with_only_columns(d.profiles.c.display_name)
                .where(d.profiles.c.id == u)
            )
            == "Test User"
        )


def test_public_only_preview(monkeypatch):
    monkeypatch.setattr(d, "preview_without_db", True)
    with TestClient(app) as root:
        assert root.get("/api/health").json() == {"status": "up"}
        assert root.head("/api/health").status_code == 200
        assert root.get("/api/health/ready").status_code == 503
        assert root.get("/api/v1/auth/me").status_code == 503
        assert root.post("/api/internal/process-jobs").status_code == 503


def test_vercel_never_uses_local_models(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setenv("AI_APPROVED_ORGS", "demo")
    monkeypatch.setenv("OLLAMA_MODEL", "synthetic")
    assert providers.config("demo", "ollama")[0] is None
    monkeypatch.delenv("VERCEL")
    monkeypatch.setenv("VERCEL_ENV", "preview")
    assert providers.config("demo", "ollama")[0] is None


def test_ready_fails_closed(monkeypatch):
    monkeypatch.setattr(d, "engine", None)
    with TestClient(app) as root:
        assert root.get("/api/health").json() == {"status": "up"}
        assert root.get("/api/health/ready").status_code == 503
        assert root.get("/api/v1/integrations/status").status_code == 401


def test_diagnostic_scope_and_quota(api, monkeypatch):
    setup(api)
    path = "integrations/ai/check/gemini"
    assert api.post(path).status_code == 403
    monkeypatch.setenv("AI_APPROVED_ORGS", api.headers["x-workspace"])
    monkeypatch.setenv("GEMINI_MODEL", "test")
    monkeypatch.setenv("GEMINI_API_KEY", "test")

    async def sample(org, source, task, check_provider):
        assert task == "resume" and source.startswith("Synthetic Applicant")
        return {"summary": "React", "metrics": {"provider": check_provider}}

    monkeypatch.setattr(providers, "generate", sample)
    assert ok(api.post(path))["provider"] == "gemini"
    assert api.post(path).status_code == 429
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "new-build")
    assert api.post(path).status_code == 200
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "third-build")
    assert api.post(path).status_code == 429
    assert api.post("integrations/ai/check/ollama").status_code == 422
