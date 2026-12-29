import subprocess
import time, os, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from sqlalchemy import or_, select
from sqlalchemy.exc import OperationalError, NoResultFound
import httpx
import db as d
from sandbox import extract, Quarantined
import storage
import providers, asyncio
from fastapi import HTTPException
from scoring import score


def retries():
    return max(0, min(5, int(os.getenv("MAX_JOB_RETRIES", "2"))))


def pending(fast=None):
    cutoff = (
        dt.datetime.now(dt.timezone.utc)
        - dt.timedelta(seconds=max(180, int(os.getenv("JOB_LEASE_SECONDS", "240"))))
    ).isoformat()
    j = d.jobs.c
    with d.engine.begin() as c:
        stale = j.stage.in_(["Parsing", "Matching"]) & (j.updated < cutoff)
        c.execute(
            d.jobs.update()
            .where(stale, j.attempt > retries())
            .values(stage="Failed", error="Lease expired", updated=d.now())
        )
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


def run(o, i):
    return process_job(o, i)


def bounded():
    deadline = time.monotonic() + min(145, max(1, int(os.getenv("JOB_TIME_BUDGET_SECONDS", "125"))))
    count = 0
    for args in pending():
        if (
            count >= max(1, min(8, int(os.getenv("JOB_BATCH_SIZE", "2"))))
            or time.monotonic() >= deadline
        ):
            break
        if count and deadline - time.monotonic() < 100:
            break
        if process_job(*args, deadline=deadline):
            count += 1
    return {"processed": count}


def process_job(o, i, deadline=None):
    j = d.jobs.c
    with d.engine.begin() as c:
        if c.dialect.name == "postgresql":
            doc_id = c.scalar(
                select(j.doc)
                .where(j.org == o, j.id == i, j.stage == "Queued")
                .with_for_update(skip_locked=True)
            )
            if not doc_id or not c.scalar(
                select(d.docs.c.id).where(d.docs.c.id == doc_id).with_for_update(skip_locked=True)
            ):
                return False
            if c.scalar(select(j.id).where(j.doc == doc_id, j.stage.in_(["Parsing", "Matching"]))):
                return False
        if not c.execute(
            d.jobs.update()
            .where(j.org == o, j.id == i, j.stage == "Queued")
            .values(stage="Parsing", updated=d.now(), attempt=j.attempt + 1)
        ).rowcount:
            return
        job = d.one(c, d.jobs, o, i)
        doc = d.one(c, d.docs, o, job["doc"])
    try:
        try:
            ext = doc["extraction"] or extract(doc["filename"], storage.get(doc))
        except (ValueError, TimeoutError, subprocess.TimeoutExpired):
            raise Quarantined(
                "Parsing failed. Manual review required. Check damage or file protection."
            ) from None

        if not doc["extraction"]:
            configured, state = providers.config(o)
            ext["inference"] = {"state": state}
            if (configured or os.getenv("AI_FALLBACK_PROVIDER")) and ext["ats"]["readable"]:
                # First line is conventionally the name. Omit it from external input.
                source = "\n".join(ext["text"].splitlines()[1:])[:14000]
                try:
                    timeout = min(28, deadline - time.monotonic()) if deadline else 28

                    async def infer():
                        return await asyncio.wait_for(
                            providers.generate(o, source, "resume"), timeout
                        )

                    output = asyncio.run(infer())
                    ext["inference"] = {
                        "state": "Extractive suggestions · verify against original",
                        **output,
                    }
                except asyncio.TimeoutError:
                    ext["inference"] = {"state": "AI unavailable (timeout)"}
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
            if deadline and time.monotonic() >= deadline:
                with d.engine.begin() as c:
                    c.execute(
                        d.jobs.update()
                        .where(j.id == i, j.attempt == job["attempt"], j.stage == "Matching")
                        .values(stage="Queued", updated=d.now())
                    )
                return True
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
                result = d.add(c, d.results, org=o, application=aid, version=vid, report=report)
                if doc["source"] == "Demo" and ext["ats"]["readable"]:
                    from demo import example_decision

                    example_decision(c, o, job["actor"], app, v, result, report)
                d.audit(c, o, job["actor"], "Screened", aid, version=vid)
        stage = "Completed" if ext["ats"]["readable"] else "Needs review"
        error = ""
    except (httpx.HTTPError, OperationalError):
        stage = "Queued" if job["attempt"] <= retries() else "Failed"
        error = "Temporary service failure"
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

    return True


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
