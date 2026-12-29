# Verification report

|Feature|Implemented|Tested|Remaining work|
|---|---|---|---|
|FastAPI, scoring and reporting|Implemented and verified|30 pytest cases passed, including 100 documents across four roles, ATS, decisions, PDF, XLSX and CSV|Two upstream deprecation warnings|
|Activity and demo|Implemented and verified|30 documents, 35 applications, duplicate replay, fixture decisions and reset|Hosted performance|
|PostgreSQL|Implemented and verified|Temporary PostgreSQL 19, Alembic 003, two workspaces, simultaneous dispatch, grants and restrictive RLS for SELECT, INSERT, UPDATE, DELETE on clients|Live Supabase client TLS, 003, required indexes, rollback and two-tenant CRUD policy tests passed|
|Auth|Implemented and verified by API|Live generated signup and recovery OTPs, ES256 validation, password update, login, refresh, logout and synthetic user cleanup|Both branded emails confirmed by the designated recipient. Production browser session pending|
|Storage|Implemented and verified|Ticket replay, scope checks, invalid paths, three private buckets, live signed upload/read, unsigned denial and cleanup|Local Edge against hosted Supabase passed. Production browser upload pending|
|AI|Implemented and verified|Separate live synthetic calls returned three validated skill citations each. Groq used 819 tokens and Gemini used 406. Fallback tested with mocked errors|Authorize selected workspace IDs|
|Cron|Requires manual configuration|Bearer guard, lease recovery, cancellation, serverless dispatch and PostgreSQL locks|Extensions, Vault and disabled schedule installed. Add the production origin and verify HTTP delivery|
|Vercel|Requires manual configuration|Root schema instance, Linux Python 3.12 wheel resolution dry run, local Next production build, TypeScript, same-origin health and dashboard routes|Protected Preview built both services. Unified production deployment verified before hardening|
|Playwright|Implemented and verified|11 Edge workflows passed on the isolated build. Two intercepted OTP tests passed on the Supabase build. A prior corrupt-document timeout passed in isolation and in the full rerun. Live account tests are described below|Production end-to-end workflow|

Sam Verma scored 5/5 required, 1/5 preferred and 6/10 overall (60%) for Frontend. Backend had 2/4 required, 0/2 preferred and 2/6 overall (33%). The deterministic evaluation had 24 synthetic cases, precision, recall and F1 of 1.0 on those fixtures. TXT, PDF and DOCX parsed. Image text was unavailable with OCR disabled. This is not a general accuracy estimate.

The diagnostic on temporary loopback PostgreSQL reported SSL off as expected for that isolated test cluster. Both Supabase pooler ports later established SSL. FastAPI imported with hosted configuration and NullPool. npm ci, pip check, Ruff and the Next.js production build succeeded. No separate frontend lint or component test script exists. Ajv validated the instance against the downloaded Vercel schema with schema self-validation disabled because the published draft declaration conflicts with an unrelated numeric exclusiveMinimum. The Vercel Preview build installed requirements.txt and served both services.

The repository and reachable Git history were scanned locally using detect-secrets and provider-specific patterns. The Secret Keyword finding in apps/web/tests/hr.ts is a fictional test password. No confirmed live credential was found in scanned text. The ignored root environment contains sensitive material. Keep it out of source control and synced backups. Rotate any credential that has been exposed outside the intended private environment.

## Live verification scope

The local production build and FastAPI connected to the designated Supabase project. A disposable account received Supabase-generated codes through the test harness. Only the email request steps were intercepted in this browser check. Real OTP verification, reload, sign-out, recovery, password update and sign-in with the new password succeeded. A separate delivery check sent signup and recovery emails to the authorized test inbox. Invalid codes, cooldown, expiry and resend were exercised with intercepted responses.

The live browser exercised two roles, a screening decision, shortlist, CSV export, logout and sign-in. The ATS screen read PDF, DOCX and PNG fixtures with on-device extraction. A PDF went through signed private text upload and a manually invoked local job endpoint. The endpoint rejected an unauthenticated request and processed one synthetic job with AI metrics when authorized. Temporary workspaces and users for these browser runs were removed.

Public-only Vercel Preview served the UI, API liveness and reader assets. Workspace requests and readiness returned 503 by design. The initial web-only deployment returned API 404s. Release e5332a4 served both services, processed synthetic text and passed two scheduled HTTP checks. The browser scenarios do not establish exhaustive coverage of every permission-specific control.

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

## Production incident regression

A replay of the signup request helper from fd1a52c in isolated Edge, with the loopback request intercepted, produced TypeError Failed to fetch. The old client submitted a POST to http://127.0.0.1:8126/api/v1/auth/session?signup=true from the visitor's browser. There was no HTTP response. This replay cannot determine the precise network error in the original browser session.

Node configuration tests check Production and Preview with deliberately stale local overrides, missing settings and invalid Supabase origins. Edge exercises HTML routing errors, expired sessions and the exact Supabase Auth and application destinations. The server tests cover Ollama denial and unavailable database behavior. The public Google report initially classified the old hostname as unsafe. A later check returned no data for both hostnames. Only a verified site owner can inspect the private Search Console report. Do not treat automated application tests as reputation clearance.

The subsequent Auth API check returned the stable production domain for both default and requested production redirects, with no loopback in the generated signup link. Management access is still needed to inspect the entire redirect list. OTP verification uses codes directly. The link fallback and the original local API request are separate findings.

## Demo AI verification

Both live free-tier adapters returned grounded skill selections from a synthetic resume in the local cloud test. The remote input was limited to canonical dictionary skill labels. HTTP 429 and timeout fallback were simulated. Unsupported workspaces made no provider calls. Screening scores and interview templates remain deterministic. The AI summary displays only model-selected terms that passed server validation.

A fresh disposable Supabase signup code was rejected with HTTP 403 and otp_expired after 610 seconds. Both provider adapters passed locally. The first live deployment returned a 503 on the Gemini check. A follow-up increased the diagnostic budget and added safe upstream error categories. The production retry on 90f014a returned HTTP 200 with validated selections in 10.3 seconds. The initial cause remains unconfirmed. Groq returned validated selections in production and both scheduled screening jobs produced summaries. Provider failover was tested with simulated errors.

The production exercise retained two synthetic resumes across four roles. The initial DOCX result missed an employment range because line breaks inside a single Word paragraph were discarded. The browser test now checks Word breaks, carriage returns and tabs. Existing scores remain unchanged.
