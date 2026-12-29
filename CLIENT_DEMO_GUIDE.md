# Synthetic client walkthrough

1. Use local synthetic mode from README or a dedicated hosted staging project with DEMO_MODE=true. Without a scanner, enable ALLOW_UNSCANNED_EXTRACTION only for synthetic files. Confirm Cron before using hosted staging. Leave AI disabled until both authorization and a free provider account are verified.
2. Sign in, open More → Demo guide → Open demo workspace. The seed creates three clients, six roles and 30 originals. There are 35 applications, a repeated upload, Next JS aliases, projects, missing requirements and negative statements. Wait for completion. At two jobs per minute allow at least 15 minutes on Cron. With OCR off, expect 27 completed documents and three needing review. The four fictional decisions are predefined demo fixtures independent of scores.
3. Open Talent pool and inspect two roles for the same candidate. Check the highlighted source line and the separate ATS breakdown. Inspect the seeded Shortlisted and On hold examples. Compare candidates. Review and approve an interview question. Add a note and export PDF, Excel and CSV.
4. Create a separate practice workspace for uploads. Add Lumina Labs and two open roles. Analyze a job description and approve the skills below. Select both roles during Add resumes and paste the following.

~~~text
Sam Verma
sam@example.com
Skills: Next JS, React, TypeScript, JavaScript, Tailwind CSS, Git, SQL
Projects: Built an ecommerce storefront using Next JS and React.
2023 – Present
~~~

|Role|Required|Preferred|Expected|
|---|---|---|---|
|Frontend Developer|Next.js, React, TypeScript, JavaScript, Tailwind CSS|Git, REST APIs, Jest, Node.js, Figma|5/5 required and 6/10 overall|
|Backend Developer|Node.js, SQL, REST APIs, Git|AWS, Docker|2/4 required and 2/6 overall|

5. Shortlist Frontend only. Confirm Backend stays New. Edit criteria, rescreen and inspect the old decision snapshot. Refresh, sign out and sign back in. Verify persistence. Upload synthetic PDF and DOCX files and repeat with the browser closed during processing.
6. In the creator account use Demo guide → Reset demo → Confirm reset only when ready to discard that synthetic workspace. Reset is disabled for shared demos or additional uploads. It does not remove private cloud objects automatically. Review old workspace prefixes privately before any approved cleanup. Disable hosted demo mode after the session.
