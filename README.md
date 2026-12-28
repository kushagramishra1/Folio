# Folio AI

Local recruitment screening preview for synthetic documents. No production deployment. The core workflow uses the API, a persistent SQL database and a separate worker. Model suggestions require explicit server configuration. Review [implementation status](docs/implementation.md) before use.

[Home](docs/screens/demo.png) · [Screening](docs/screens/screening-1366.png) · [Evidence](docs/screens/profile.png) · [Matrix](docs/screens/matrix.png) · [Architecture](docs/architecture.md) · [Operations](docs/operations.md)

## Windows quick start

Run from the repository root. Use Node 24 or a compatible newer runtime with npm, Python 3.12 and Edge. The local test machine ran Python 3.10.11 and Node 26.7.0. Substitute python for py -3.12 if already on PATH. Keep this sandbox on loopback. Do not place real data in a synced folder.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r apps\api\requirements.txt
npm.cmd --prefix apps/web ci
npm.cmd --prefix apps/web run build
Set-Location apps/api
..\..\.venv\Scripts\python.exe -m alembic upgrade head
..\..\.venv\Scripts\python.exe -m uvicorn main:app --port 8126 --no-access-log
~~~

Open two more PowerShell terminals at the repository root. Start the durable polling worker in one and the web server in the other.

~~~powershell
Set-Location apps/api
..\..\.venv\Scripts\python.exe worker.py
~~~

~~~powershell
npm.cmd --prefix apps/web run start -- -p 3126 -H 127.0.0.1
~~~

Open [Folio](http://127.0.0.1:3126) and [API docs](http://127.0.0.1:8126/docs). Use Ctrl+C in each terminal to stop. For development use npm.cmd --prefix apps/web run dev -- -p 3126 -H 127.0.0.1 instead of start.

## Three-minute walkthrough

1. Create a local account using fictional credentials. Open More → Demo guide and choose Open demo workspace. The worker ingests 30 generated originals across six roles and three fictional clients. At default local settings 27 documents are readable and three images require OCR. Demo guide → Reset demo → Confirm reset replaces only the creator's synthetic workspace. Wait for jobs to finish before resetting.
2. Copy Sam's example from Demo guide. Use Add resumes, select both Lumina Labs roles, enter Sam Verma and paste the text. Visit More → Talent pool. Open the 60% and 33% cells. Frontend has five required skills and one preferred. Backend has two required. Inspect the Next JS project excerpt and the TypeScript mention.
3. Confirm Shortlisted for Frontend with Reviewed role evidence. Check Backend is still New. Open Shortlist for Frontend, choose Export, then Download. Names are anonymized by default. Edit criteria, approve and save a new version. Inspect History before selecting and rescreening. Use More → Logout, sign in again and return to the demo.
4. In ATS checker, Try sample and Recheck. Append Education: BSc on a new line. Recheck for the 80 to 100 quick-check change. No application is created.

## Bulk screening

Open Home or Screening and select **Bulk screening**. If there are no open roles, add a client first, create the roles and approve their criteria. Select the target roles, choose or drop up to 100 files, and check the application count before starting. The same controls also accept single files and named pasted text. Reopen the file picker to add files without clearing the list.

The upload panel separates submission errors from worker results. When part of an upload fails, remove the invalid files and choose replacements, or view the accepted results immediately. The latest screening panel shows completed jobs and outstanding issues. Use **View role matrix** to switch between results for different roles. Home shows the outstanding queue after a reload.

Select applicants on Screening to compare them, download a report, rescreen a revised role or choose **Screen for other roles**. Only reuse documents when authorized. Decisions remain separate for each vacancy.

## Verification

Run the following from the root with local services running. The browser tests create synthetic accounts and persistent synthetic records. Use a dedicated development database. API tests replace the engine with an isolated in-memory database.

~~~powershell
Set-Location apps/api
..\..\.venv\Scripts\python.exe -m pytest -q
..\..\.venv\Scripts\python.exe evaluate.py
..\..\.venv\Scripts\python.exe -m ruff check .
Set-Location ../web
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd test -- --workers=1
~~~

The demo browser assertion assumes local OCR is disabled. Linux CI uses Playwright Chromium. See [configuration, deployment and recovery](docs/operations.md).
