# Configuration and recovery

## Runtime configuration

Use apps/api/.env for both Python processes and apps/web/.env.local for Next. Templates contain placeholders. Keep files out of Git and sync clients. The API also accepts process variables. Browser settings are compiled at build time. The application has no requirement for live provider credentials for synthetic local use.

| Variables | Service, source and behavior |
|---|---|
| NEXT_PUBLIC_API_URL | Web build. API origin without /api/v1. Defaults to http://127.0.0.1:8126. |
| ENVIRONMENT, DATABASE_URL | API, worker and Alembic. Defaults local, sqlite:///folio.db. Hosted requires PostgreSQL URL from a dedicated Supabase development project. Use postgresql+psycopg and TLS. Run migrations through a direct connection. |
| ALLOWED_ORIGINS | API. Comma-separated web origins without trailing slash, loopback 3126 by default. |
| SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | API. Project URL and public key from project settings. An empty URL selects local sessions only in local mode. Hosted login requires both. Configure asymmetric JWT signing and verified email. |
| SUPABASE_SERVICE_ROLE_KEY, STORAGE_BUCKET | API and worker only. Use project server secret with appropriate Supabase authorization and a manually provisioned private bucket such as folio-private. Absent hosted settings prevent storage operations. Local files use private SQL blobs. |
| CELERY_BROKER_URL | API environment and Celery services. Use authenticated rediss URL from managed Redis in staging. Defaults to redis://localhost:6379/0. Polling worker needs no broker. |
| MAX_UPLOAD_SIZE_MB, DEMO_MODE | API. Positive integer limit 8 and synthetic demo enabled locally by default. Demo creation is blocked in hosted mode. |
| OCR_ENABLED, TESSERACT_PATH | API and worker. Default false. Enable with true and specify the installed executable if absent from PATH. Missing OCR produces a quality flag. |
| CLAMSCAN_PATH | API and worker. Absolute installed ClamAV clamscan executable, with signatures maintained separately. Required outside local mode. Nonzero exit, timeout or absence leaves the file blocked. Scanner skipped by default locally. |
| AI_PRIMARY_PROVIDER, AI_APPROVED_ORGS | API and worker. Choose groq, gemini or ollama and explicitly allow comma-separated workspace UUIDs without spaces. Missing or mismatched values disable inference. Use only synthetic text. |
| GROQ_API_KEY, GROQ_MODEL, GEMINI_API_KEY, GEMINI_MODEL | API and worker. Set only for the selected provider using its console credentials and enabled model ID. Absence disables calls. |
| OLLAMA_BASE_URL, OLLAMA_MODEL | API and worker. Default http://127.0.0.1:11434. Set a downloaded chat model. Also accepts the Docker service ollama or host.docker.internal on port 11434. |
| AI_REQUEST_TIMEOUT | API and worker. Positive HTTP timeout in seconds, defaults to 25. |

The remaining template entries are reserved and ignored. There is no live SMTP, OAuth, webhook, fallback, monitoring or embedding setup. Never put server credentials into NEXT_PUBLIC variables. Test provider configuration with an approved synthetic description and inspect the returned model metadata. A configured label does not verify connectivity. For optional local inference inspect available memory with Get-CimInstance Win32_OperatingSystem and available disk with Get-PSDrive. After installing Ollama and reviewing model license and hardware requirements, run ollama pull qwen2.5:3b and ollama list. Set OLLAMA_MODEL to that tag. No automatic download occurs.

## Linux containers

Create a root .env with POSTGRES_PASSWORD set to a unique URL-safe development password. Use a separate directory for secrets when operating outside development. Compose uses the local authentication branch, Postgres blob storage, Tesseract and Redis. It does not load apps/api/.env automatically. Stop native processes first.

~~~powershell
docker compose up --build
docker compose ps
docker compose exec worker celery -A worker:queue inspect ping
docker compose logs --tail 50 worker
docker compose down
~~~

Keep volumes to retain data. For separate services use celery -A worker:queue worker -c 2 and one celery -A worker:queue beat --schedule=/tmp/folio-beat from apps/api. For local Redis alone, docker run --name folio-redis --publish 127.0.0.1:6379:6379 redis:7-alpine. Stop it with docker stop folio-redis. Prefer Linux containers for Celery and OCR. Compose has not been executed here.

## Hosted staging plan

~~~mermaid
flowchart LR
 Vercel --> API
 API --> Supabase
 Beat --> Redis --> Worker
 Worker --> Supabase
 Worker --> Provider
~~~

1. Use separate Supabase projects, Redis instances, domains, credentials and backups for each environment. Never reuse demo records. Configure redirect allowlists and site URL in Auth. Create a private bucket with no public object policies. Verify anon, authenticated and cross-workspace direct reads fail. The current database connection uses owner privileges. Require a least-privilege review before real use.
2. On Railway create services from apps/api/Dockerfile for a release task, API, worker and single scheduler. Set ENVIRONMENT=staging, managed URLs and origins. Provide the scanner binary and maintained signatures separately. Run alembic upgrade head once before starting processes. The API image honors PORT. Use /api/v1/health/ready for database connectivity. This check does not prove storage, broker or inference readiness.
3. Build apps/web as a Vercel Next app with NEXT_PUBLIC_API_URL set to the HTTPS API origin. Update CORS and Supabase redirects to the exact web origin. Verify email, two-tenant access, signed-in download denial, revocation, upload, retry, model connectivity, client export and logout using synthetic records. No external service was provisioned or deployed.
4. Monitor queue age, repeated attempts, failures, parser timeouts, ClamAV signatures, DB space, provider error rates and unusual access. Disable request body and authorization logging. Celery inspection plus a timed synthetic job is stronger than the API status alone.

## Recovery and privacy

Back up encrypted PostgreSQL data and private objects together with the schema revision. Test restore in a separate project. Stop writes, restore the matched snapshot, confirm counts and object hashes, revoke old sessions and outstanding shares and run synthetic acceptance checks. For SQLite stop writers and use SQLite backup including committed WAL data. Never copy only a live database file. Prefer rollback to an app version compatible with the current schema. Downgrading revision 002 drops shares and base drops all tables. Only run destructive rollback on a disposable database.

Jobs are durable in SQL. After broker loss start Redis, a single scheduler and workers. A polling worker can drain the same database with Celery stopped. Jobs abandoned during parsing or matching are eligible after five minutes. Retry failures manually. Confirm result uniqueness before reopening intake. Downloads require successful extraction. Binary parsing has a child process timeout and Linux resource limits. It still needs a dedicated restricted container and independent security review. Metadata and signatures are checked before the scan gate. No claim of complete isolation.

There is no operational personal-data deletion workflow yet. Before real use implement retention schedules, consent, removal across originals, extracted text, derived evidence, snapshots, provider retention, downloads, shares, indexes, logs and backup expiry. Preserve nonidentifying audit facts separately. Local database files are unencrypted and the current workspace resides under OneDrive. Keep every test synthetic.
