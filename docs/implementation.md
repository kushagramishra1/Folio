# Folio implementation
Empty workspace. Parent instructions identify a separate Kryntel repository.
- [x] Inspect Site, scaffold dependencies and durable local data
- [x] Authenticate, calibrate, upload once, screen twice, decide, export and verify persistence
- [ ] Expand parsing, reporting, review, integrations and tenant safeguards. Partial implementation below.
- [x] Seed synthetic data, test, build, document deployment and gaps

## Engineering report

### Recruiter workflow follow-up

Bulk screening now accepts multiple files and roles in a single workflow. The client submits bounded multipart groups and displays real job counts. Recruiters can remove bad files, retry remaining files, export ready results and reuse selected documents across vacancies. The optional job-description assistant has a labeled local dictionary mode when model access is unavailable. See the [recruiter verification log](recruiter-qa.md) for test cases and screenshots.

The subsequent backend test run passed 14 tests, including a real local worker cold start and multipart replay. The original checks below describe the initial delivery. All local accounts in these tests are synthetic workspace administrators exercising recruiter actions. Assigned recruiter permissions and external service connections remain outside this verification.

This is a local synthetic demo. Do not upload identifiable applicant data. No deployment or external messaging was performed. The original private Site remains unchanged. Source reference commit a1ed5a3144c7ba6daab8b6bc8115bafe8450a613 was inspected in an ignored checkout. The original test.cjs reported 77 checks passed against the original source. That count is separate from application tests.

### Implementation map

| Area | Verified locally | Remaining work or external dependency |
|---|---|---|
| apps/web | Next App Router production build, strict TypeScript, React Query, Zod, Lucide, Inter, original SVG and licensed assets. Local browser flow and responsive captures. | Generated API schema types with custom fetch. Native controls and reference CSS. No full shadcn, Tailwind, TanStack Table, Motion, Hook Form or Recharts integration. Split the large page component. Expand accessibility, focus restoration and visual regression assertions. |
| apps/api and migrations | FastAPI, Pydantic, SQLAlchemy, two Alembic revisions, SQLite session persistence and scoped API checks. | PostgreSQL, hosted JWTs, private Supabase storage and deny-by-default RLS paths externally unverified. No pgvector, direct SQL isolation tests or least-privileged worker role. Freeze metadata definitions in immutable migration revisions before additional schema changes. |
| Authentication | Local signup, login, logout, two workspaces, admin invitation binding and one-use acceptance. | Supabase signup and login require configuration. Verification, recovery, refresh, OTP and full role/assignment access incomplete. No separate platform admin UI. |
| Clients and roles | Client creation, manual calibration, required and preferred units, immutable versions and stale decisions. Editing, archival, role details and OR units implemented. | No job-file import, template library, quantified conditions or automated JD ambiguity resolution. |
| Intake and identity | TXT, PDF, DOCX, paste, selected roles, distinct hash storage, repeated submissions, CSV mapping and preview. OCR-disabled scans require review. | Image OCR requires Tesseract. Hosted scanning requires ClamAV. Email flags only. No stable person registry, phone or similarity matching, merge/undo, full consent, erasure, retention, ZIP, careers, referral or inbox pipelines. |
| Screening and talent | Application-specific results, search, filters, selection, comparison, explicit rescreen, evidence, status confirmation, immutable history, cross-role matrix and reassignment to open roles. | Sorting, filtering and selection primarily in-browser. No secure blind review, complete profile corrections, consent-based rediscovery, private inline original preview or per-criterion verification. |
| Review | Notes, corrections, feedback, manual questions, interview log and confirmed decisions. | Manual interview entries use text. No structured schedule, calendar sync, external communication or reviewer approvals. |
| Reports | CSV, XLSX and PDF contents verified. Anonymous share snapshot, expiry and revocation tested at API level. | Limited columns, no full report suite, branding or stored generated files. Shares permit anyone holding the link until expiry or revocation. |
| Analytics and activity | Real stage and source counts, mean first-shortlist time, application and document counts, scoped event stream and history. | More filters, funnel, latency statistics, event exports, append-only database enforcement and feedback administration remain. |
| Integrations | Generic CSV import and exports. Access status distinguishes unavailable vendors. | No Greenhouse, Lever, Zoho Recruit, Workable or custom ATS transport, webhook validation or sync cursors. No OAuth/SMTP delivery. |
| Operations | Local server, worker, health, migrations, generated files, screenshots and tests. | Dockerfiles, Compose, CI, Railway and Vercel configs prepared. Docker, Redis, Celery delivery and cloud hosting unverified. |

### Agent coverage

| Module | Outcome |
|---|---|
| 1 Orchestrator | SQL jobs, polling, per-target commits, stage SSE endpoint, manual retry, cancel and lease recovery. No full dependency DAG, jittered dead letters, heartbeat or distributed interruption test. |
| 2 JD intelligence | Configurable extractive suggestions with recruiter opt-in and approval. Mocked contracts only. |
| 3 Documents | File checks, bounded binary parser subprocess, page text, table flags, conditional OCR. Basic header and ZIP/image inspection occurs in API. No complete geometry, column analysis or independent sandbox. |
| 4 Resume extraction | Local email and section extraction, configured model excerpts stored on initial parse. No complete person schema. |
| 5 Normalization | Dictionary v1 aliases, boundaries, contextual abbreviations, mention and polarity handling. Static dictionary and RapidFuzz helper. No versioned dictionary editor, embeddings, spaCy or semantic review pipeline. |
| 6 Experience | Union of explicit employment month intervals and recorded assessment date. Limited headings. No verified skill-duration allocation or exhaustive project attribution. |
| 7 ATS | Quick v1 and partial document v2. Untested checks excluded. Standalone recheck and quick PDF. No comprehensive layout inference or retained historical standalone versions. |
| 8 Evidence | Per-unit original excerpts and offsets, fractions and flags. Deterministic context heuristics only. |
| 9 Consistency | Repetition, contradictory mentions, instructions and date warnings. No full JD overlap or cross-document contradiction analysis. |
| 10 Summary | Factual evidence sections only. No model-generated narrative summary. |
| 11 Questions | Editable manual templates with approval history. No targeted model generation or question export. |
| 12 Reports | Real permission-scoped exports and share snapshots. No complete generator audit/version catalog. |
| 13 Quality | Span assertions and typed citation validation. Malformed model output retried once. No comprehensive independent QA agent. |

Agent functions share the worker and provider contract. Individual tool registries, complete execution records, budgets, automatic fallback and full model performance evaluation are outstanding.

## Evidence and fixes

- Network restrictions blocked initial package installation. Scoped dependency downloads succeeded. The TypeScript 7 API broke OpenAPI generation. TypeScript 5.9.3 restored generation. npm reported zero vulnerabilities on install. pip check found no broken requirements. A basic staged-file scan for common secret formats and private files returned no matches. This is not a security audit.
- The API decision test caught a duplicate action argument. Excluding the repeated field fixed it. Python -m pytest -q passed 11 tests including three provider parameterizations, file isolation gate, retry, expiry and 100 × 4 batch idempotency. The bulk case used an in-memory SQL database and invoked real worker functions synchronously. A simulated stale lease is distinct from a killed Celery process.
- Sam scored 6/10 overall, 5/5 required on Frontend and 2/6 overall, 2/4 required on Backend. Next JS appeared as both a mention and applied evidence. Quick ATS went from 80 to 100. The API test checked stale criteria, original decision history, logout, denied access and CSV, PDF and XLSX contents.
- python evaluate.py measured 24 synthetic skill cases with dictionary v1 and no model. Precision, recall, F1, positive alias accuracy and exact span checks were 1.00, with zero observed false positives and negatives. Standalone scoring took 24.7 ms total, about 970 cases per second on that run. All 169 Next.js spelling pairs passed separately. Three of four generated file types produced readable text. PNG required OCR. ATS was repeatable. This small hand-written set does not estimate real-world hiring or model accuracy. Field extraction quality, live provider failures and end-to-end throughput were not measured.
- python -m alembic upgrade head, downgrade base and upgrade head succeeded against a fresh disposable SQLite database. python -m ruff check . and npm run build succeeded. Playwright used Edge with an actual TXT upload, two independent roles, a CSV download and sign-in persistence. It caught signup state remaining active after logout and a stale client-list race. Both were corrected. The demo test counts 27 completed and three unreadable file jobs for 35 applications.
- [Comparison](screens/comparison.png) and [clickable screenshots](screens/index.html) cover the seven requested views. Home and Screening were checked at 390, 768, 1366 and 1440 pixels for page overflow. The original top bar now includes More and a workspace selector. Detailed review uses a drawer. Shortlist is scoped to the selected role and ATS has a dedicated view. Counts and vertical spacing differ from the seeded prototype.

## Next release gates

1. Keep synthetic-only access until role and record assignments, hosted SQL and storage permissions, scanner validation, privacy controls, secure sessions and external security review are complete.
2. Exercise PostgreSQL and Redis recovery under concurrency. Add unique parent request keys, version-aware job deduplication, bounded transient retries, parser confinement and observable worker health. Avoid full-workspace payloads for production.
3. Validate OCR and approved inference on a larger held-out dataset. Finish candidate identity, correction, versioning, consent and deletion before external intake.
4. Complete outstanding review, scheduling, vendor, analytics and presentation workflows. Run staging recovery, permission and accessibility suites before any deployment.

See [README](../README.md), [architecture and scoring](architecture.md) and [operations](operations.md) for commands and variable names.
