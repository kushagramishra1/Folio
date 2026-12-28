# Recruiter workflow verification

Run the API, local worker and production web server using [the README](../README.md). Use a disposable local database. These tests use synthetic accounts and real HTTP requests. They leave test workspaces in the development database. No messages are sent.

~~~powershell
Set-Location apps/api
..\..\.venv\Scripts\python.exe -m pytest -q
..\..\.venv\Scripts\python.exe -m ruff check .
Set-Location ../web
npm.cmd run build
~~~

After starting the built app on port 3126 in a separate terminal, run the browser suite from apps/web.

~~~powershell
npm.cmd test -- --workers=2 --reporter=line
~~~

## Browser coverage

| Test file | User actions and checks |
|---|---|
| flow.spec.ts | Signup, first client, role calibration, upload once to two roles, change status, anonymized CSV, ATS, logout and login. Checks page width at 390, 768, 1366 and 1440 pixels. |
| demo.spec.ts | Open More, enter Demo guide, seed a synthetic workspace, wait for 27 readable files and three images requiring review, open Talent pool, switch back. Assumes OCR disabled. |
| recruiter.spec.ts | Select and clear roles and files, submit 100 synthetic TXT files to four roles, verify 100 documents, 100 jobs, 400 applications and 400 results. Follow evidence from the matrix, filter, sort, search, select across pages, compare, expand ATS, download CSV/XLSX/PDF, repeat the upload, edit one role, rescreen and verify 500 historical results. Exercise bad-file replacement, pasted text and screening existing applicants for another role. |
| actions.spec.ts | Profile tabs, original download, employment timeline, questions, notes, correction, interview, cancellation, feedback, stage reversal, decision history, shortlist sharing, guest link and revocation. Also checks reports, analytics, activity, client edit and archive, job description suggestions, CSV mapping, role assignment, team invitation, settings, workspace switching, help, reset, ATS upload and edit, corrupt document, retry and cancellation. |
| mobile.spec.ts | Phone-sized viewport, drag-and-drop, named-file error, partial completion, role switching, back out of a decision, page reload, offline upload and retry. |
| recovery.spec.ts | Abort dashboard requests deliberately, then exercise initial Retry, refresh recovery and local sign-out. Success responses come from the real server. |

The shared test harness creates accounts and roles through the real API for focused actions. The first two tests also create accounts through the UI. PDF, DOCX and image ingestion run through the demo. The 100-file browser volume test uses text files. The monthly duration check expects 29 inclusive months from January 2022 to May 2024.

## Problems reproduced and corrected

- A slow binary parse held up cached screenings and small text submissions. The local poller now has separate execution paths. Cold-starting both exposed a Celery request initialization race. Local threads now call the domain function directly and the Celery adapter calls that same function. test_polling.py starts an actual fresh Python worker over a temporary SQLite database with both types queued.
- A failed file used to leave users unsure what had been submitted. The new uploader lists failures, keeps successful uploads, and lets users replace the affected files or view accepted results. It also retains the local selection if connectivity fails while the dialog stays open.
- A pending document could block the entire export. Export now states how many records are ready and how many are excluded. Only ready results go to the report generator.
- The previous selection could persist after a filter or status change. The updated screening view clears incompatible selections and keeps report export IDs separate.
- Without a model, description analysis previously returned a configuration error. The local scan offers verbatim terms from the skill dictionary with excerpts. Reviewers approve each classification. No live provider or vendor account was used.

[Bulk upload](screens/bulk-upload.png) · [Completed screening](screens/bulk-results.png) · [Deployment limitations](implementation.md)

## Recorded run

The production web build, strict type check and Ruff passed. Pytest passed 14 tests. The final two-worker Edge run passed eight workflows in 3.2 minutes, including the offline and 100-file scenarios. The additional dashboard interruption test passed separately in 35.4 seconds. Tests ran against local administrator accounts with synthetic records and real SQL persistence. No real hiring data, paid model, calendar, email or external ATS service was used.
