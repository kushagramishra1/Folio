# Verification report

|Feature|Implemented|Tested|Remaining work|
|---|---|---|---|
|FastAPI, scoring and reporting|Implemented and verified|20 pytest cases passed, including 100 documents across four roles, ATS, decisions, PDF, XLSX and CSV|Two upstream deprecation warnings|
|Activity and demo|Implemented and verified|30 documents, 35 applications, duplicate replay, fixture decisions and reset|Hosted performance|
|PostgreSQL|Implemented and verified|Temporary PostgreSQL 19, Alembic 003, two workspaces, simultaneous dispatch, grants and restrictive RLS for SELECT, INSERT, UPDATE, DELETE on clients|Live Supabase client TLS, 003, required indexes, rollback and two-tenant CRUD policy tests passed|
|Auth|Implemented and verified by API|Live generated signup and recovery OTPs, ES256 validation, password update, login, refresh, logout and synthetic user cleanup|SMTP delivery and hosted browser session|
|Storage|Implemented and verified|Ticket replay, scope checks, invalid paths, three private buckets, live signed upload/read, unsigned denial and cleanup|Hosted browser uploads|
|AI|Implemented and verified|Separate live synthetic calls returned three validated skill citations each. Groq used 819 tokens and Gemini used 406. Fallback tested with mocked errors|Authorize selected workspace IDs|
|Cron|Requires manual configuration|Bearer guard, lease recovery, cancellation, serverless dispatch and PostgreSQL locks|Extensions, Vault and disabled schedule installed. Add the production origin and verify HTTP delivery|
|Vercel|Requires manual configuration|Root schema instance, Linux Python 3.12 wheel resolution dry run, local Next production build, TypeScript, same-origin health and dashboard routes|Service discovery and deployment logs|
|Playwright|Implemented and verified|9 passed on production Next and local API. Cloud bundle checked for secrets. Cloud login, OTP and recovery forms verified with external browser requests blocked|Real mailbox delivery and hosted end-to-end workflow|

Sam Verma scored 5/5 required, 1/5 preferred and 6/10 overall (60%) for Frontend. Backend had 2/4 required, 0/2 preferred and 2/6 overall (33%). The deterministic evaluation had 24 synthetic cases, precision, recall and F1 of 1.0 on those fixtures. TXT, PDF and DOCX parsed. Image text was unavailable with OCR disabled. This is not a general accuracy estimate.

The diagnostic on temporary loopback PostgreSQL reported SSL off as expected for that isolated test cluster. Both Supabase pooler ports later established SSL. FastAPI imported with hosted configuration and NullPool. npm ci, pip check, Ruff and the Next.js production build succeeded. No separate frontend lint or component test script exists. Ajv validated the instance against the downloaded Vercel schema with schema self-validation disabled because the published draft declaration conflicts with an unrelated numeric exclusiveMinimum. The configuration has not been built on Vercel.

The repository and reachable Git history were scanned locally using detect-secrets and provider-specific patterns. The Secret Keyword finding in apps/web/tests/hr.ts is a fictional test password. No confirmed live credential was found in scanned text. The ignored root environment contains sensitive material. Keep it out of source control and synced backups. Rotate any credential that has been exposed outside the intended private environment.

## Reproduction

Use a clean checkout without cloud credentials for the synthetic browser suite. Use the README setup, run the API and worker against one disposable SQLite file and the built web server on port 3126. Run the following from the repository root in PowerShell.

~~~powershell
Push-Location apps/api
..\..\.venv\Scripts\python.exe -m pytest -q
..\..\.venv\Scripts\python.exe evaluate.py
..\..\.venv\Scripts\ruff.exe check .
Pop-Location
Push-Location apps/web
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd test -- --workers=1
Pop-Location
~~~

On a disposable local PostgreSQL cluster only, use the foliotest superuser, create no-login roles anon and authenticated, apply Alembic, then run scripts/verify_postgres.py from apps/api. It creates synthetic records and restrictive policies. Never point it at a shared or production environment.
