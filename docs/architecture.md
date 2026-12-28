# Architecture and API

The Next App Router client uses React Query to fetch the active administrator workspace. URL query parameters identify the view and role. A bearer token lives in session storage. The workspace preference is stored separately. Local scrypt passwords, opaque eight-hour sessions and private database blobs are development equivalents. Hosted mode uses Supabase asymmetric JWT verification and server-only storage calls.

~~~mermaid
flowchart LR
  Browser --> Next
  Browser -->|Bearer and workspace| FastAPI
  FastAPI --> SQL
  FastAPI --> Supabase
  SQL --> Poller
  Poller --> Worker
  SQL --> Beat
  Beat --> Redis --> Celery
  Celery --> Worker
  Worker --> SQL
  Worker -->|approved org only| Model
~~~

## Tenancy

~~~mermaid
flowchart LR
  Token --> Actor --> Membership
  Workspace --> Membership
  Membership -->|admin| ScopedRecord
  ScopedRecord --> Original
  ShareToken -->|expiry and revocation| FrozenFields
~~~

Only administrators have general access. A private share discloses ordinal candidate IDs, role, version, coverage and skill names. A client must guard the link. Copies already downloaded cannot be revoked. Each workspace is a server authorization boundary. PostgreSQL migration 001 enables RLS with default deny for direct nonowner access. The privileged application owner bypasses RLS. Do not expose its credentials. API filtering remains essential. SQLite lacks RLS. The prototype's Hide names option is cosmetic and insufficient for blind review.

~~~mermaid
erDiagram
  ORGANIZATIONS ||--o{ MEMBERS : contains
  ORGANIZATIONS ||--o{ CLIENTS : serves
  CLIENTS ||--o{ ROLES : owns
  ROLES ||--o{ VERSIONS : freezes
  ORGANIZATIONS ||--o{ DOCUMENTS : stores
  DOCUMENTS ||--o{ JOBS : queues
  DOCUMENTS ||--o{ APPLICATIONS : supplies
  ROLES ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o{ RESULTS : records
  VERSIONS ||--o{ RESULTS : calibrates
  ORGANIZATIONS ||--o{ EVENTS : logs
  ORGANIZATIONS ||--o{ SHARES : authorizes
~~~

The document is the identity unit in this preview. A changed file is a distinct record even with the same email. The matrix flags repeated emails. Structured JSON holds role details, evidence, extraction, ATS checks and event snapshots. The app does not derive unique people counts from files.

## REST

The authoritative schema is [openapi.json](../apps/web/openapi.json). All operations use /api/v1. Send Authorization Bearer and X-Workspace from /auth/me for workspace requests. Local signup uses POST /auth/session?signup=true. The frontend uses generated schema types and a hand-written transport. /dashboard/overview includes the full scoped screen data. /applications supports limit, offset, name, role, client and status. The browser currently filters and paginates the overview locally. /dashboard/analytics groups application records by stage and original source. Mean time uses UTC creation to first shortlist, excluding never-shortlisted records, retaining reversals.

POST /resumes/upload accepts multipart file, name and repeated versions fields. Omitting versions stores an original for POST /screening/multi-role with resume_version_ids, role_version_ids and Idempotency-Key. It returns child job IDs, counts and progress URLs. Requests spanning multiple originals return multiple jobs. Empty targets mean previous results exist. Use GET /screening/batches/{id} or its /events stream. The UI polls the workspace every 1.6 seconds while active. POST /screening/jobs/{id}?action=retry or cancel controls jobs. The database queue is authoritative. Stale processing leases recycle after five minutes. One scheduler per Redis environment.

~~~mermaid
flowchart LR
  Upload --> Validate --> Digest
  Digest -->|existing| Extraction
  Digest -->|new| Parse
  Parse --> OCR --> Extraction
  Extraction --> ApplicationA --> ResultA
  Extraction --> ApplicationB --> ResultB
~~~

### Bulk intake

POST /api/v1/resumes/bulk-upload accepts multipart files and versions fields. A request supports 1–100 files and 1–20 current open role versions, with a 32 MB total cap. The browser groups uploads into requests of up to 25 files or 24 MB and limits each file to 8 MB. The server checks access to every target before ingesting a file. Its ordered response gives a document ID, duplicate flag and optional job ID for each accepted file, or a per-file error. Repeating an upload reuses the workspace content hash and existing results. A duplicate can create applications for new roles. The local worker processes text and cached extractions separately from new binary files.

When inference is unavailable the job description tool returns local dictionary mentions with source excerpts. Recruiters choose which to add as required or preferred. The scan does not assign priority or infer missing terms.

## Evidence and agents

~~~mermaid
flowchart TD
  JD --> Suggestions --> HumanApproval --> Version
  Original --> Parser --> Text
  Text --> Timeline
  Text --> Checks
  Text --> OptionalInference
  Text --> AliasRules --> Excerpts
  Version --> Excerpts --> SpanChecks --> Coverage
  Coverage --> Review
~~~

Dictionary v1 uses NFKC and casefold, controlled separators, boundary checks, alias groups, contextual abbreviation guards and scoped negatives. Criteria are comma or newline separated. OR combines alternatives. Evidence offsets index original Python text. Applied and positive list occurrences count once per unit. Required and preferred ratios use their respective denominators. Overall combines the two after removing overlap. Zero denominators or unreadable originals have null coverage. Skill coverage does not verify professional use. No automatic decisions. Employment durations are inclusive unions of explicit month spans under employment headings. Year-only ranges get review flags. Background passages are source text.

Document content is untrusted. Providers receive delimited text without tools. Contact pattern redaction is incomplete. Only explicitly enabled synthetic organizations should use it. Extractive suggestions require a verbatim quote containing its term. The adapter retries malformed output once. Citation existence alone cannot validate interpretation. Scoring remains deterministic and independent.

~~~mermaid
flowchart LR
  Text --> QuickV1
  Text --> Structure
  File --> Integrity
  File --> LayoutFlags
  Structure --> AssessedPoints
  Integrity --> AssessedPoints
  LayoutFlags --> AssessedPoints
  AssessedPoints --> Readability --> V2
~~~

Quick v1 awards 20 each for email, skills heading, work or project heading, education or training heading and date range. Document v2 uses the ten checks in scoring.py. Partial credit applies to sparse text flags, incomplete headings, skills and work structure. An absent education section and unavailable layout, formatting and integrity checks are excluded. The score is rounded from 100 times earned over assessed maximum. Below 20 alphanumeric characters or excessive replacement characters suppress the v2 score. Original upload and edited text checks are separate. Standalone checks retain no server-side report.

~~~mermaid
stateDiagram-v2
  New --> Confirmation
  Confirmation --> New: cancel
  Confirmation --> Snapshot: accept
  Snapshot --> Shortlisted
  Shortlisted --> Confirmation: reverse
  Snapshot --> History
~~~

The same revision check applies to holds and other decisions. Notes, corrections, feedback, scheduling records and approved manual questions are role-specific append operations. Reports accept application IDs and csv, pdf or xlsx. Share access accepts a token in POST /presentations. The browser uses a URL fragment to avoid sending the token in the request URL.
