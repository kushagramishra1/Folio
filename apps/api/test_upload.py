from test_flow import api as api, setup, ok, signin
from worker import pending, run


def test_local_description(api, monkeypatch):
    monkeypatch.delenv("AI_PRIMARY_PROVIDER", raising=False)
    setup(api)
    text = "Next JS, React, TypeScript. AWS preferred. No experience with Git needed."
    data = ok(api.post("jobs/analyze-description", json={"text": text}))
    assert data["method"] == "Local skill scan"
    assert [p["term"] for p in data["passages"]] == ["Next JS", "React", "TypeScript", "AWS"]
    assert all(p["term"] in p["quote"] and p["quote"] in text for p in data["passages"])


def test_mixed_bulk(api):
    versions = setup(api)
    files = [
        ("files", (f"person{i}.txt", f"Candidate {i} Skills: React, Next.js, Node.js".encode()))
        for i in range(100)
    ]

    def send(items):
        return api.post("resumes/bulk-upload", files=items, data={"versions": versions})

    assert send(files + files[:1]).status_code == 422
    items = ok(send([files[0], ("files", ("bad.pdf", b"invalid")), files[0]]))
    assert items[1]["error"] and items[2]["duplicate"] and items[0]["batch"] == items[2]["batch"]
    assert len(ok(send(files))) == 100
    assert len(pending()) == 100
    for job in pending():
        run(*job)
    assert all(r["duplicate"] and not r["batch"] for r in ok(send(files)))
    data = ok(api.get("dashboard/overview"))
    assert len(data["documents"]) == 100 and len(data["results"]) == 200
    signin(api, True, "separate@example.com")
    assert send(files[:1]).status_code == 404
    assert not ok(api.get("dashboard/overview"))["documents"]
