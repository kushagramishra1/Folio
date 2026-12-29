from test_flow import api as api, ok, setup
import db as d
from worker import pending, run
from demo import roles, seed
from main import ingest


def test_bulk(api):
    vids = setup(api)
    for title, r, p in roles[2:4]:
        ok(
            api.post(
                "jobs",
                json=dict(
                    title=title,
                    required=r,
                    preferred=p,
                    client=ok(api.get("dashboard/overview"))["clients"][0]["id"],
                    approved=True,
                ),
            )
        )
    vids = [v["id"] for v in ok(api.get("dashboard/overview"))["versions"]]
    o = api.headers["x-workspace"]
    u = ok(api.get("auth/me"))["id"]
    with d.engine.begin() as c:
        ids = [
            ingest(
                c,
                o,
                u,
                "Test",
                "test.txt",
                f"Test {i} person{i}@example.com Skills: SQL, AWS".encode(),
                [],
            )["document"]
            for i in range(100)
        ]
    body = dict(resume_version_ids=ids, role_version_ids=vids)

    def send():
        return api.post("screening/multi-role", headers={"Idempotency-Key": "batch"}, json=body)

    response = ok(send())
    assert ok(send()) == response
    body["role_version_ids"] = vids[:2]
    assert send().status_code == 409
    assert len(pending()) == 100
    for args in pending():
        run(*args)
    with d.engine.connect() as c:
        assert len(d.rows(c, d.docs, o)) == 100
        assert len(d.rows(c, d.apps, o)) == len(d.rows(c, d.results, o)) == 400
        assert all(r["extraction"] for r in d.rows(c, d.docs, o))


def test_demo(api):
    setup(api)
    user = ok(api.get("auth/me"))["id"]
    o = seed(user)
    for args in pending():
        run(*args)
    with d.engine.connect() as c:
        assert len(d.rows(c, d.apps, o)) == len(d.rows(c, d.results, o)) == 35
        assert {r["status"] for r in d.rows(c, d.apps, o)} == {"New", "Shortlisted", "On hold"}
        assert len(d.rows(c, d.events, o, d.events.c.action == "Duplicate upload")) == 1
    assert seed(user, True) != o
    assert len(ok(api.get("dashboard/overview"))["roles"]) == 2
