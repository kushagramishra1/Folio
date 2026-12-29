# Folio recruiter workflows

| Existing surface | New location | Design finding |
| --- | --- | --- |
| Home, open roles, processing and recent activity | Home and Jobs | Repeated counts, retry counters and job stages distract from pending reviews. |
| More → Clients | Clients | The company list lacks contact and hiring context. |
| Create role, Edit criteria, description analysis | Jobs → Create job or Edit criteria | A long form mixes job details with review and approval. |
| Add resumes and Bulk screening | Screen resumes and Upload resumes | Both opened the same uploader. Keep file selection, paste, removal, retry and multi-job selection together. |
| Screening, evidence and comparison | Candidates | Separate job fit from resume readability. Keep filters, evidence, bulk selection, comparison and rescreening. |
| Talent pool and Assign | All job matches | Retain the cross-job matrix and actions. |
| Candidate tabs | Candidate drawer | Keep evidence, background, interview prompts, notes, history, original and prior results. |
| Shortlist and sharing | Shortlists and Reports | Keep explicit download, sharing and revocation. |
| Interview log | Interviews | Historical records are free text. Never infer a date, completion or cancellation from prose. |
| Reports and Analytics | Reports | Both used the same pipeline and export actions. |
| ATS checker | Check ATS score | Preserve standalone checks and the PDF download. |
| Events | Activity and candidate history | Hide operational events, IDs and versions. Keep the original audit data unchanged. |
| Integrations | Import resumes | Keep CSV import. Remove unavailable connector placeholders. |
| Account, Settings and Team | Settings and account menu | Keep profile, workspace, invitation and sign-out actions. |
| Help and Demo guide | Help | Both used the same guide. Keep demo creation where enabled. |
| Signup, login, recovery, verification and password reset | Signed-out account screens | Keep the Supabase session and OTP flows. |

## Existing data boundaries

The overview does not provide a reliable batch key for completed screening events, report job names, structured interview records, verified job-specific experience, or team display names. Group only screenings that resolve to a single processing operation through their application and job criteria. Keep reports and ambiguous records separate. Count distinct resume records, show documented employment separately from job fit and use generic team labels. Account invitations require an account identifier. Keep exchange explicit and private. Notification delivery and calendar synchronization have no existing API. External sharing and hiring decisions require explicit action.

## Interview records

The schedule form stores the interview time in UTC and the interviewer in the existing Interview reason. The schedule renders in the browser time zone. A later cancellation or interview supersedes the prior appointment for that application. A past appointment requires follow-up until a recruiter confirms completion with feedback. This supports one active appointment per application. Existing free-text records stay available. No calendar invitation or email is sent.

## Visual regression

Run the Playwright capture test with local authentication enabled and a disposable local database. It writes synthetic desktop and mobile screenshots to the ignored apps/web/ux-review/after directory. The local comparison gallery also contains captures from the prior interface. No test data is required in Production.
