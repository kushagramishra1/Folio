# Folio AI

Folio helps recruiters review resumes against approved job criteria. A candidate can apply to multiple roles, each with its own evidence, score, and hiring decision. AI suggestions are optional. Recruiters approve the criteria and decide each application's status.

## Review workflow

1. Create a client and a role, then approve the required and preferred skills.
2. Upload resumes or paste text and screen candidates for one or more roles.
3. Compare candidates and check matched skills against highlighted resume excerpts.
4. Record notes, interview questions, and decisions. Export reports as PDF, Excel, or CSV.

## Run locally on Windows

Use **Python 3.12**, **Node.js 24**, and PowerShell. Start each terminal in the repository root.

For an isolated demo, use a clean checkout without local environment files or cloud credentials in the shell. Use synthetic resumes only. Local accounts and documents stay in SQLite. No Supabase project or AI key is required.

### Install dependencies

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r apps/api/requirements.txt
npm.cmd --prefix apps/web ci
```

### Start the API in terminal 1

Choose a fresh database filename for the first run. Use the same filename in terminal 2. Alembic gives `MIGRATION_DATABASE_URL` priority, so point it at the local database too.

```powershell
Set-Location apps/api
$env:APP_ENV = "local"
$env:DATABASE_URL = "sqlite:///synthetic-test.db"
$env:MIGRATION_DATABASE_URL = $env:DATABASE_URL
..\..\.venv\Scripts\python.exe -m alembic upgrade head
..\..\.venv\Scripts\python.exe -m uvicorn main:app --port 8126 --no-access-log
```

### Start the worker in terminal 2

Keep the worker running to process resumes and screening jobs.

```powershell
Set-Location apps/api
$env:APP_ENV = "local"
$env:DATABASE_URL = "sqlite:///synthetic-test.db"
..\..\.venv\Scripts\python.exe worker.py
```

### Start the web app in terminal 3

```powershell
npm.cmd --prefix apps/web run dev -- -p 3126 -H 127.0.0.1
```

Open [Folio](http://127.0.0.1:3126), sign in with a local account, and select **More → Demo guide → Open demo workspace**. The [demo walkthrough](CLIENT_DEMO_GUIDE.md) covers sample candidates, expected results, and exports.

The Next.js development server forwards `/api` requests to FastAPI on port 8126. Check [API health](http://127.0.0.1:3126/api/health) through the web app. For a local production build, set `$env:FOLIO_LOCAL_PROXY = "1"` in both the build and start shells.

## Hosted deployment

Vercel serves the [Next.js app](apps/web/) and [FastAPI service](apps/api/) on one origin. Supabase provides PostgreSQL, authentication, private file storage, and scheduled processing.

1. [Create the Supabase project](SUPABASE_SETUP.md) and [configure environment variables](ENVIRONMENT_SETUP.md).
2. [Run database migrations](DATABASE_MIGRATION.md), [configure authentication and email](SUPABASE_AUTH_SETUP.md), and [set up private storage](SUPABASE_STORAGE_SETUP.md).
3. [Deploy to Vercel](VERCEL_DEPLOYMENT.md) and [configure Supabase Cron](SUPABASE_CRON_SETUP.md) to process queued jobs.

## Development references

- [Implementation status](IMPLEMENTATION_STATUS.md) covers architecture, integrations, and limitations.
- [Test results](TEST_RESULTS.md) summarize completed checks and outstanding verification.
- [CI workflow](.github/workflows/check.yml) lists the API, configuration, and Playwright test commands.
