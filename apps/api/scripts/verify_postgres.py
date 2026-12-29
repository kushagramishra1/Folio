"""Only for a migrated disposable local cluster with anon and authenticated roles."""

import sys, os

os.environ.update(
    SUPABASE_URL="", AI_PRIMARY_PROVIDER="", AI_FALLBACK_PROVIDER="", AI_APPROVED_ORGS=""
)
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import db as d
from sqlalchemy import text
from fastapi.testclient import TestClient
from main import app
from worker import bounded
from demo import roles, sam
import concurrent.futures


def verify():
    if not d.local or d.engine.url.host != "127.0.0.1" or d.engine.url.username != "foliotest":
        raise RuntimeError("Requires a disposable loopback foliotest cluster")
    with d.engine.connect() as c:
        c.connection.driver_connection.execute(
            (Path(__file__).resolve().parents[3] / "supabase/policies/rls_policies.sql").read_text()
        )
        c.commit()
    old = ""
    for i in range(2):
        with TestClient(app, base_url="http://test/api/v1/") as t:
            r = t.post(
                "auth/session?signup=true",
                json=dict(email=d.uid() + "@example.com", password=d.uid()),
            )
            r.raise_for_status()
            t.headers["Authorization"] = "Bearer " + r.json()["token"]
            org = t.get("auth/me").json()["organizations"][0]["id"]
            t.headers["X-Workspace"] = org
            if i:
                t.headers["X-Workspace"] = old
                assert t.get("dashboard/overview").status_code == 403
                print("PASS organization isolation")
                break
            old = org
            cid = t.post("clients", json={"name": "Synthetic"}).json()
            for title, req, pref in roles[:2]:
                t.post(
                    "jobs",
                    json=dict(title=title, client=cid, required=req, preferred=pref, approved=True),
                ).raise_for_status()
            vids = [x["id"] for x in t.get("dashboard/overview").json()["versions"]]
            t.post(
                "resumes/upload",
                files={"file": ("x.txt", sam.encode())},
                data={"name": "Sam", "versions": vids},
            ).raise_for_status()
            with concurrent.futures.ThreadPoolExecutor(2) as pool:
                assert (
                    sum(item["processed"] for item in pool.map(lambda _: bounded(), range(2))) == 1
                )
            reports = [x["report"] for x in t.get("dashboard/overview").json()["results"]]
            assert [(r["overall"]["pct"], r["required"]["n"]) for r in reports] == [
                (60, 5),
                (33, 2),
            ]
            print("PASS concurrent claims and independent coverage")
    for role in ["anon", "authenticated"]:
        with d.engine.connect() as c:
            c.exec_driver_sql("grant select,update,delete,insert on clients to " + role)
            c.exec_driver_sql("set local role " + role)
            assert not c.scalar(text("select count(*) from clients"))
            assert c.exec_driver_sql("update clients set name=name").rowcount == 0
            assert c.exec_driver_sql("delete from clients").rowcount == 0
            try:
                d.add(c, d.clients, org=old, name="forbidden", details={})
            except Exception as exc:
                assert exc.orig.sqlstate == "42501"
            else:
                raise AssertionError()
            c.rollback()
            print("PASS RLS CRUD", role)


if __name__ == "__main__":
    verify()
