# Configuration

Use the root .env.example as a template. If a .env already exists merge only missing names. Keep secrets outside synced folders and version control. On a synced Desktop prefer injecting process variables from a password manager. Existing process values take precedence. The API loads root .env then apps/api/.env outside Vercel. For the web use the two public values from the root or apps/web/.env.local. Rebuild after changing public values. Vercel manages variables directly.

## Local environment

|Variable|Required|Value source|File location|
|---|---|---|---|
|APP_ENV|Yes for cloud|production for Supabase, local for isolated tests|Root .env or process|
|DATABASE_URL|Cloud|Connect transaction URI|Root or process|
|MIGRATION_DATABASE_URL|Cloud migrations|Connect session URI|Migration shell only preferred|
|NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|Cloud|Connect and API Keys|Root or apps/web/.env.local|
|SUPABASE_URL, SUPABASE_SECRET_KEY|Cloud|Same project URL and secret API key|API process|
|CRON_SECRET|Scheduled dispatch|Random 32 bytes as Base64|API process|
|ALLOWED_ORIGINS|Cross-origin development|Exact comma-separated origins|API process|
|DEMO_MODE, ALLOW_UNSCANNED_EXTRACTION|Synthetic cloud demo only|true for dedicated test deployment|API process|
|CLAMSCAN_PATH, OCR_ENABLED, TESSERACT_PATH|Local binaries|Absolute paths and boolean|API process|
|OLLAMA_BASE_URL, OLLAMA_MODEL|Local AI only|Loopback URL and installed model|API process|

## Vercel environment

|Variable|Required|Value source|Environment|
|---|---|---|---|
|NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|Yes|Supabase dashboard|Production, separate test values for Preview|
|APP_ENV|Yes|production|Server|
|SUPABASE_URL, SUPABASE_SECRET_KEY|Yes|Project URL and private API key|Server|
|DATABASE_URL|Yes|Transaction pooler 6543|Server|
|CRON_SECRET|Yes|Same secret as Vault|Server|
|SUPABASE_RESUME_BUCKET, SUPABASE_DOCUMENT_BUCKET, SUPABASE_REPORT_BUCKET|Defaults|resumes, candidate-documents, reports|Server|
|JOB_BATCH_SIZE, JOB_TIME_BUDGET_SECONDS, JOB_LEASE_SECONDS, MAX_JOB_RETRIES|Defaults|2, 125, 240, 2|Server|
|MAX_UPLOAD_SIZE_MB, MAX_BATCH_SIZE|Defaults|8, 100|Server|
|AI_PRIMARY_PROVIDER, AI_FALLBACK_PROVIDER|For AI|groq, gemini|Server|
|GROQ_API_KEY, GROQ_MODEL, GROQ_FREE_CONFIRMED|For Groq|Console, model ID, free confirmation|Server|
|GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FREE_CONFIRMED|For Gemini|AI Studio, model ID, free confirmation|Server|
|AI_APPROVED_ORGS|For external AI|Comma-separated approved workspace UUIDs without spaces|Server|
|FREE_TIER_ONLY, AI_REQUEST_TIMEOUT, AI_MAX_RETRIES|Defaults|true, 8, 1|Server|
|DEMO_MODE, ALLOW_UNSCANNED_EXTRACTION|Synthetic only|false by default|Server|

The two services share project environment variables. Only the NEXT_PUBLIC values above are intended for client code. Never define NEXT_PUBLIC_API_URL for Vercel. APP_URL and FRONTEND_URL in the template are informational. Same-origin calls need no CORS override. Supabase handles sessions and SMTP. Keep migration credentials, SMTP and Vault bypass secrets out of Vercel.

## Optional AI

1. Open [Groq API Keys](https://console.groq.com/keys), create a dedicated key and verify access to openai/gpt-oss-20b in the [model catalog](https://console.groq.com/docs/models).
2. Open [Google AI Studio](https://aistudio.google.com/apikey), select an approved unbilled project and create a key. Check gemini-3.5-flash-lite in the [Gemini catalog](https://ai.google.dev/gemini-api/docs/models). Leave the fallback blank without authorization.
3. Verify each account's free limits and data-use terms before enabling its FREE_CONFIRMED flag. The flag records an operator decision. It cannot inspect billing or cap invoices. Do not attach billing. For local Ollama choose ollama explicitly, set the local model and clear the external fallback.
4. In Folio use the workspace ID returned by /api/v1/auth/me. Approve only workspaces authorized to send minimized text to **both** configured providers. Redaction is best effort. Keep real applicant data out of unapproved services. Redeploy and check admin integration status. Run a synthetic job and inspect its inference state and returned model metrics. A configured provider alone does not demonstrate a successful call.

## API routing

The browser always uses relative /api routes for Folio. NEXT_PUBLIC_API_URL is ignored. For a local production-style build set FOLIO_LOCAL_PROXY=1 in the build and start terminals. npm run dev enables the development proxy. FOLIO_TEST_MODE=1 selects isolated tests. On Vercel both settings are ignored. Vercel builds require the project HTTPS URL and sb_publishable_ key in the two NEXT_PUBLIC_SUPABASE variables. No legacy anon key, custom session secret or local AI endpoint is required.

## Demo AI access

AI_APPROVED_ORGS is a comma-separated server-side list of exact workspace UUIDs. Authorizing a workspace enables external processing there. Use synthetic data only. The resume adapter sends only canonical skill labels. Job-description analysis sends the redacted job description, so exclude personal or sensitive information. An administrator can test a configured provider with POST /api/v1/integrations/ai/check/{provider} using groq or gemini. It runs a fixed synthetic sample once per hour per provider, workspace and release, with a hard cap of two checks per hour across releases. A diagnostic counts toward the provider quota. It never accepts a resume or changes a score.
