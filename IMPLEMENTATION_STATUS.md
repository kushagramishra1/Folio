# Folio implementation audit

Baseline fd1a52c. Next App Router uses one client page, React Query, generated schema types and a custom fetch wrapper. The app defaults to loopback port 8126. The web-only Vercel config and Railway manifest split the deployment. FastAPI exports main:app. CI runs local SQLite, Python polling and Playwright. Compose also listed PostgreSQL, Redis and Celery.

SQLAlchemy Core defaults to SQLite locally. PostgreSQL and Psycopg were already dependencies. Alembic 001 creates live metadata and revokes browser roles, 002 adds shares. UUID strings, ISO UTC strings and JSON records support both engines. Documents store original bytes locally and previously used service-role Storage in hosted mode. A mandatory local scanner blocked hosted parsing. Local scrypt sessions and a partial JWKS implementation lacked refresh and OTP. Only administrators had workspace access.

The scoring, extraction, role matrix, audit trail, reports and demo pipeline already used real records. Provider adapters checked verbatim citations but lacked fallback. OCR depends on host binaries. The dictionary and synthetic examples are deterministic. Third-party ATS and calendar connectors remain placeholders. Original operating notes and screenshots under docs describe the baseline.

## Current implementation

The service definitions use apps/web and apps/api. The API prefix is preserved. The React shell requests protected records only after session restoration. Local testing supports isolated SQLite, while a configured Supabase URL defaults to hosted mode. Vercel workspace access requires PostgreSQL and the Supabase project origin. A Preview with only public settings serves the frontend and API liveness.

### Persistent records

|Feature|Source of truth|
|---|---|
|Identity and team|Supabase Auth subjects, profiles, organizations, members, organization_settings and assignments. Invitation hashes and acceptance history live in events. Local users and sessions remain separate.|
|Client and vacancy|clients.details contains contacts, roles and versions hold criteria, approval snapshots and historical criteria|
|Candidate and original|documents hold the tenant digest, name and extraction JSON with contact hints, education, projects, background intervals, text and ATS evidence. upload_tickets controls staging.|
|Screening|jobs own document targets and leases. Batch requests are idempotent audit receipts. Applications and results are scoped by role and immutable criteria version.|
|Decisions and interviews|events contain reviewer, note, feedback, correction, question, interview, decision snapshot and stage changes|
|Operations|artifacts references exports. Jobs and events feed progress and activity. Inference metadata is stored in extractions and job-description events. Provider approval is environment based.|

### Authorization

Direct browser database writes and reads are denied. Admins have workspace access. Assigned recruiters can read assigned dashboards, create roles, submit signed uploads, rescreen accessible documents and make decisions. Assigned hiring managers can view evidence, add notes and record interviews. Client viewers receive no dashboard recruitment records. Viewing a shortlist requires both membership and an unexpired share token. Admin-only functions include client editing, team management, private file downloads, report exports, integration diagnostics and job control. Some unsupported actions are still visible and return 403.

### Limitations

Different resume bytes create separate document versions without an automatic cross-version identity merge. No standalone template library, notification inbox or persistent provider configuration UI exists. No full historical SQLite importer is included. Duplicate detection uses exact bytes. Activity and screening progress use existing events and jobs. Parsing and Matching cover extraction and analysis, with warnings attached to results. The dashboard still fetches a complete authorized snapshot. Large workspaces may exceed function response limits and need pagination. Bulk CSV and demo ingestion still perform synchronous Storage requests. Original deletion preserves derived data. Orphaned permanent files after failed writes or demo resets require reconciliation.

No server antivirus or OCR executable is bundled. When no scanner is configured, the hosted UI uses same-origin browser PDF and OCR workers, reads DOCX text and submits only UTF-8 text. In this mode duplicate checks use the resulting text bytes. The process time budget is soft for in-flight extraction. Verify package size, subprocess behavior and real function limits before accepting untrusted files. Rate limiting for local session attempts is per process. Use Supabase Auth rate limits and platform protections in production. All screening remains advisory. See TEST_RESULTS.md for evidence and external dependencies.
