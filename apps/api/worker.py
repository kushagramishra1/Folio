import time, os, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from sqlalchemy import or_, select
from sqlalchemy.exc import OperationalError, NoResultFound
from celery import Celery
import db as d
from sandbox import extract, Quarantined
import storage
import providers, asyncio
from fastapi import HTTPException
from scoring import score

queue = Celery("folio", broker=os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0"))
queue.conf.beat_schedule = {"dispatch": {"task": "worker.dispatch", "schedule": 4.0}}


def pending(fast=None):
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=5)).isoformat()
    j = d.jobs.c
    with d.engine.begin() as c:
        c.execute(
            d.jobs.update()
            .where(j.stage.in_(["Parsing", "Matching"]), j.updated < cutoff)
            .values(stage="Queued", updated=d.now())
        )
        query = select(j.org, j.id).where(j.stage == "Queued")
        if fast is not None:
            doc = d.docs.c
            reusable = or_(doc.filename.ilike("%.txt"), doc.extraction.is_not(None))
            query = query.join(d.docs, (doc.org == j.org) & (doc.id == j.doc)).where(
                reusable if fast else ~reusable
            )
        return list(c.execute(query.order_by(j.attempt.desc(), j.created).limit(100)))


@queue.task
def dispatch():
    for o, i in pending():
        run.delay(o, i)


@queue.task(name="worker.run", soft_time_limit=150, time_limit=180)
def run(o, i):
    process_job(o, i)


def process_job(o, i):
    j = d.jobs.c
    with d.engine.begin() as c:
        if not c.execute(
            d.jobs.update()
            .where(j.org == o, j.id == i, j.stage == "Queued")
            .values(stage="Parsing", updated=d.now(), attempt=j.attempt + 1)
        ).rowcount:
            return
        job = d.one(c, d.jobs, o, i)
        doc = d.one(c, d.docs, o, job["doc"])
    try:
        ext = doc["extraction"] or extract(doc["filename"], storage.get(doc))
        if not doc["extraction"]:
            configured, state = providers.config(o)
            ext["inference"] = {"state": state}
            if configured and ext["ats"]["readable"]:
                # First line is conventionally the name. Omit it from external input.
                source = "\n".join(ext["text"].splitlines()[1:])[:14000]
                try:
                    output = asyncio.run(providers.generate(o, source, "resume"))
                    ext["inference"] = {
                        "state": "Extractive suggestions · verify against original",
                        **output,
                    }
                except HTTPException as error:
                    ext["inference"] = {"state": str(error.detail)}
        with d.engine.begin() as c:
            if not c.execute(
                d.jobs.update()
                .where(j.org == o, j.id == i, j.stage == "Parsing", j.attempt == job["attempt"])
                .values(stage="Matching", updated=d.now())
            ).rowcount:
                return
            if not doc["extraction"]:
                d.change(c, d.docs, o, doc["id"], extraction=ext)
        for aid, vid in job["targets"]:
            with d.engine.begin() as c:
                app = d.one(c, d.apps, o, aid)
                v = d.one(c, d.versions, o, vid)
                if app["role"] != v["role"] or app["doc"] != doc["id"]:
                    raise ValueError("Scope mismatch")
                if d.rows(
                    c, d.results, o, d.results.c.application == aid, d.results.c.version == vid
                ):
                    continue
            report = score(ext["text"], v["criteria"], ext["ats"]["readable"])
            with d.engine.begin() as c:
                if not c.execute(
                    d.jobs.update()
                    .where(
                        j.org == o, j.id == i, j.stage == "Matching", j.attempt == job["attempt"]
                    )
                    .values(updated=d.now())
                ).rowcount:
                    return
                d.add(c, d.results, org=o, application=aid, version=vid, report=report)
                d.audit(c, o, job["actor"], "Screened", aid, version=vid)
        stage = "Completed" if ext["ats"]["readable"] else "Needs review"
        error = ""
    except Quarantined as e:
        stage, error = "Failed", str(e)
    except Exception as e:
        stage = "Failed"
        error = type(e).__name__ + " — verify file integrity, password and page limits"
    with d.engine.begin() as c:
        c.execute(
            d.jobs.update()
            .where(
                j.org == o,
                j.id == i,
                j.stage.in_(["Parsing", "Matching"]),
                j.attempt == job["attempt"],
            )
            .values(stage=stage, error=error, updated=d.now())
        )


def drain(fast, stop):
    """Keep text and cached work moving while binary parsers run in children."""
    while not stop.is_set():
        try:
            jobs = pending(fast)
            for args in jobs:
                if stop.is_set():
                    return
                process_job(*args)
            if not jobs:
                time.sleep(0.6)
        except (OperationalError, NoResultFound):
            # A concurrent reset can remove a claimed job. Re-read the durable queue.
            time.sleep(1)


if __name__ == "__main__":
    stop = Event()
    with ThreadPoolExecutor(max_workers=2) as pool:
        lanes = [pool.submit(drain, fast, stop) for fast in (True, False)]
        try:
            while True:
                for lane in lanes:
                    if lane.done():
                        lane.result()
                time.sleep(1)
        except KeyboardInterrupt:
            pass
        finally:
            stop.set()
