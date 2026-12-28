import datetime as dt
from background import timeline
from test_flow import api as api, ok, setup
from test_flow import signin
from worker import pending, run
import db as d


def test_intervals():
    t = timeline(
        "Experience:\nJan 2023 - Jun 2023\nMay 2023 - Present\nInternships: Mar 2021 - Apr 2021\nEducation: 2016 – 2020",
        dt.date(2023, 8, 1),
    )
    assert t["employment_months"] == 8 and len(t["warnings"]) == 1


def test_recovery(api):
    vid = setup(api)[0]
    job = ok(
        api.post(
            "resumes/upload",
            files={"file": ("dev.txt", b"Skills: React, TypeScript, JavaScript")},
            data={"name": "Dev", "versions": [vid]},
        )
    )["batch"]
    path = "screening/jobs/" + job
    ok(api.post(path + "?action=cancel"))
    assert not pending()
    ok(api.post(path + "?action=retry"))
    org = api.headers["x-workspace"]
    with d.engine.begin() as c:
        d.change(c, d.jobs, org, job, stage="Parsing", updated="2000")
    run(*pending()[0])
    assert not pending()
    data = ok(api.get("dashboard/overview"))
    a = data["applications"][0]
    result = data["results"][0]
    for index, action in enumerate(
        ["Note", "Correction", "Interview", "Feedback", "Decision", "Decision"]
    ):
        body = dict(
            action=action,
            result=result["id"],
            revision=index,
            reason="Clarify skill",
            status="Shortlisted" if index == 4 else "New",
        )
        ok(api.post("applications/" + a["id"], json=body))
    after = ok(api.get("dashboard/overview"))
    assert after["applications"][0]["status"] == "New"
    assert len([e for e in after["events"] if e["action"] == "Decision"]) == 2
    assert ok(api.get("applications?limit=1&name=dev"))["total"] == 1
    assert ok(api.get("dashboard/analytics"))["ever_shortlisted"] == 1
    assert "Completed" in api.get("screening/batches/" + job + "/events").text


def test_csv_and_invitations(api):
    vids = setup(api)
    workspace = api.headers["x-workspace"]
    body = dict(
        name="candidate",
        resume="description",
        csv_text="candidate,description\nLee,Skills: Next JS\n,missing name",
        versions=vids,
    )
    records = ok(api.post("integrations/csv", json=body))
    assert records[1]["error"] and not pending()
    body["confirm"] = True
    ok(api.post("integrations/csv", json=body))
    assert len(pending()) == 1
    signin(api, True, "invitee@example.com")
    invitee = ok(api.get("auth/me"))["id"]
    signin(api, False)
    code = ok(api.post("invitations", json={"actor_id": invitee}))
    assert api.post("invitations/accept", json=code).status_code == 403
    signin(api, False, "invitee@example.com")
    assert ok(api.post("invitations/accept", json=code)) == workspace
    assert api.post("invitations/accept", json=code).status_code == 409
