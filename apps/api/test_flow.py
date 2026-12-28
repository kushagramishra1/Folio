import os, io, itertools

os.environ.update(ENVIRONMENT="local", SUPABASE_URL="", DATABASE_URL="sqlite://")
import db as d
from sqlalchemy.pool import StaticPool
from sqlalchemy import create_engine

d.engine = create_engine(
    "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
)
from fastapi.testclient import TestClient
from main import app
from demo import sam, roles
from worker import run, pending
from scoring import evidence, score, ats
import pytest


@pytest.fixture
def api():
    d.meta.create_all(d.engine)
    with TestClient(app, base_url="http://test/api/v1/") as client:
        yield client
    d.meta.drop_all(d.engine)


def ok(r):
    assert r.is_success, r.text
    return r.json()


def signin(api, signup=True, email="demo@example.com"):
    token = ok(
        api.post(
            "auth/session",
            params={"signup": signup},
            json=dict(email=email, password="example-only"),
        )
    )["token"]
    api.headers.update({"Authorization": "Bearer " + token})
    api.headers.update({"x-workspace": ok(api.get("auth/me"))["organizations"][0]["id"]})


def setup(api):
    signin(api)
    cid = ok(api.post("clients", json={"name": "Lumina"}))
    for t, r, p in roles[:2]:
        ok(api.post("jobs", json=dict(title=t, client=cid, required=r, preferred=p, approved=True)))
    return [v["id"] for v in ok(api.get("dashboard/overview"))["versions"]]


def test_flow(api):
    versions = setup(api)

    def upload():
        return ok(
            api.post(
                "resumes/upload",
                files={"file": ("Sam.txt", sam.encode())},
                data={"name": "Sam", "versions": versions},
            )
        )

    doc = upload()["document"]
    assert upload()["duplicate"]
    assert len(pending()) == 1
    run(*pending()[0])
    data = ok(api.get("dashboard/overview"))
    assert len(data["documents"]) == 1
    assert [r["report"]["overall"]["pct"] for r in data["results"]] == [60, 33], data["jobs"]
    assert [r["report"]["required"]["n"] for r in data["results"]] == [5, 2]
    report = data["results"][0]["report"]
    assert [h["context"] for h in report["items"]["Next.js"]] == ["applied", "mention"]
    assert report["items"]["TypeScript"][0]["context"] == "mention"
    assert (
        ats(sam)["quick"]["total"] == 80 and ats(sam + "\nEducation: BSc")["quick"]["total"] == 100
    )
    aid = data["applications"][0]["id"]
    payload = dict(
        action="Decision",
        revision=0,
        status="Shortlisted",
        reason="Reviewed role evidence",
        result=data["results"][0]["id"],
    )
    ok(api.post("applications/" + aid, json=payload))
    assert api.post("applications/" + aid, json=payload).status_code == 409
    for revoke in (True, False):
        share = ok(api.post("shares", json={"ids": [aid]}))
        token = {"token": share["token"]}
        assert "Sam" not in str(ok(api.post("presentations", json=token)))
        if revoke:
            ok(api.post("shares/" + share["id"] + "/revoke"))
        else:
            with d.engine.begin() as c:
                d.change(c, d.shares, api.headers["x-workspace"], share["id"], expires="2001")
        assert api.post("presentations", json=token).status_code == 404
    ok(
        api.post(
            "jobs?id=" + data["roles"][0]["id"],
            json={
                **data["versions"][0]["criteria"],
                "title": "Revised",
                "version": 1,
                "required": "Rust",
            },
        )
    )
    for fmt in ("csv", "xlsx", "pdf"):
        r = api.post("reports/generate", json=dict(ids=[aid], format=fmt))
        assert r.is_success, r.text
        if fmt == "csv":
            assert b"Shortlisted" in r.content and b"Sam" not in r.content
        elif fmt == "xlsx":
            import openpyxl

            assert openpyxl.load_workbook(io.BytesIO(r.content)).active["D2"].value == "Shortlisted"
        else:
            import pdfplumber

            with pdfplumber.open(io.BytesIO(r.content)) as pdf:
                assert "Shortlisted" in pdf.pages[0].extract_text()
    ok(api.post("auth/logout"))
    assert api.get("auth/me").status_code == 401
    signin(api, False)
    after = ok(api.get("dashboard/overview"))
    assert [a["status"] for a in after["applications"]] == ["Shortlisted", "New"]
    assert (
        next(e for e in after["events"] if e["action"] == "Decision")["details"]["snapshot"]
        == report
    )
    assert len(after["versions"]) == 3
    org = api.headers["x-workspace"]
    signin(api, True, "other@example.com")
    assert not ok(api.get("dashboard/overview"))["applications"]
    assert api.get("resumes/" + doc + "/download").status_code == 404
    api.headers.update({"x-workspace": org})
    assert api.get("dashboard/overview").status_code == 403


def test_aliases():
    variants = "Next.js|next.js|Next JS|next js|NEXT JS|NEXT.JS|NextJS|nextjs|Next-JS|next-js|Next_JS|Next . js|Next   JS".split(
        "|"
    )
    for x, y in itertools.product(variants, repeat=2):
        assert evidence(x, y)
    for x, y in [
        ("JavaScript", "Java"),
        ("React Native", "React"),
        ("C++", "C"),
        ("C#", "C"),
        ("Nuxt.js", "Next JS"),
        ("NoSQL", "SQL"),
        ("Next JS", "JavaScript"),
        ("GitHub", "Git"),
        ("JavaScript", "TypeScript"),
    ]:
        assert not evidence(x, y)
    assert score(
        "No experience with Next.js, but built Next JS",
        dict(required="Next JS, Next.js", preferred=""),
    )["overall"] == dict(n=1, d=1, pct=100)
    assert score("text", dict(required="", preferred=""))["overall"]["pct"] is None
