"""Start the actual local worker with both queue types present on disk."""

import os, sys, subprocess, time
from pathlib import Path
from sqlalchemy import create_engine, select
import db as d
from demo import fixture, sam
from main import ingest
from auth import workspace


def test_concurrent_start(tmp_path):
    url = "sqlite:///" + (tmp_path / "queues.db").as_posix()
    db = create_engine(url)
    d.meta.create_all(db)
    with db.begin() as c:
        u = d.uid()
        o = workspace(c, "Queue test", u)
        client = d.add(c, d.clients, org=o, name="Synthetic", details={})
        role = d.add(
            c, d.roles, org=o, client=client, version=1, title="Test", state="Open", details={}
        )
        version = d.add(
            c,
            d.versions,
            org=o,
            role=role,
            number=1,
            criteria={"required": "SQL", "preferred": "React"},
        )
        for i in [0, 1]:
            ext, raw = fixture(i, sam)
            ingest(c, o, u, "Sam", "test." + ext, raw, [version])
    env = {
        **os.environ,
        "ENVIRONMENT": "local",
        "DATABASE_URL": url,
        "SUPABASE_URL": "",
        "AI_PRIMARY_PROVIDER": "",
        "CLAMSCAN_PATH": "",
    }
    worker = subprocess.Popen([sys.executable, "worker.py"], cwd=Path(__file__).parent, env=env)
    try:
        end = time.monotonic() + 75
        while time.monotonic() < end:
            assert worker.poll() is None, "poller crashed"
            with db.connect() as c:
                stages = list(c.execute(select(d.jobs.c.stage)).scalars())
                if stages == ["Completed", "Completed"]:
                    assert len(d.rows(c, d.results, o)) == 2
                    return
            time.sleep(0.25)
        raise AssertionError(stages)
    finally:
        if worker.poll() is None:
            worker.terminate()
        worker.wait(timeout=15)
        db.dispose()
