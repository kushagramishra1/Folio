# Folio AI

Folio is a recruitment review workspace. Next.js and FastAPI share one Vercel origin. Supabase provides PostgreSQL, Auth, private Storage, Cron and Vault. Recruiters approve criteria and make decisions. Model suggestions never determine candidate status.

Start with [implementation status](IMPLEMENTATION_STATUS.md) and [test evidence](TEST_RESULTS.md). Follow [Supabase setup](SUPABASE_SETUP.md), [environment](ENVIRONMENT_SETUP.md), [migrations](DATABASE_MIGRATION.md), [email](SUPABASE_AUTH_SETUP.md), [files](SUPABASE_STORAGE_SETUP.md), [deployment](VERCEL_DEPLOYMENT.md), then [Cron](SUPABASE_CRON_SETUP.md). See the [demo guide](CLIENT_DEMO_GUIDE.md) before showing synthetic data. Older notes in docs are historical.

## Windows setup

Use Python 3.12 and Node 24. From the repository root run the following in PowerShell.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r apps/api/requirements.txt
npm.cmd --prefix apps/web ci
$env:FOLIO_LOCAL_PROXY="1"
npm.cmd --prefix apps/web run build
~~~

For a local synthetic smoke test in a clean checkout without any .env files, set a fresh SQLite filename in both Python terminals. Keep the same filename for both processes. Avoid existing databases.

~~~powershell
Set-Location apps/api
$env:APP_ENV="local"
$env:DATABASE_URL="sqlite:///synthetic-test.db"
..\..\.venv\Scripts\python.exe -m alembic upgrade head
..\..\.venv\Scripts\python.exe -m uvicorn main:app --port 8126 --no-access-log
~~~

Repeat the first three lines in a second terminal and run `..\..\.venv\Scripts\python.exe worker.py`. From the root in a third terminal run `npm.cmd --prefix apps/web run start -- -p 3126 -H 127.0.0.1`. Open http://127.0.0.1:3126. Local accounts and files remain isolated. For cloud staging configure the root environment first, migrate Supabase, rebuild Next and use the same server commands without the Python local overrides. Keep FOLIO_LOCAL_PROXY only when running the frontend and API together on your development machine. Use Cron for hosted processing.
