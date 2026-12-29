# One Vercel project

Use [Vercel Services](https://vercel.com/docs/services), [service routing](https://vercel.com/docs/services/routing) and [FastAPI discovery](https://vercel.com/docs/frameworks/backend/fastapi). The root vercel.json selects FastAPI first for /api/*, then Next.js. The API receives the original path. Next uses a local proxy only outside Vercel. No Next API routes exist.

|Root Directory|Framework Preset|Build Command|Install Command|Output Directory|
|---|---|---|---|---|
|Repository root (.)|Services auto-detection|Leave unset|Leave unset|Leave unset|
|apps/web service|Next.js|npm run build via detection|npm lockfile|Framework default|
|apps/api service|FastAPI main:app|Python runtime|requirements.txt|Framework default|

1. Confirm [plan eligibility](https://vercel.com/docs/plans/hobby) for the intended client use, service availability and [function limits](https://vercel.com/docs/functions/limitations). Hobby is for personal non-commercial usage. Obtain approval before any paid plan. Use the local synthetic demo while eligibility is unresolved.
2. Sign in to the correct Vercel team. Reuse the project linked to kushagramishra1/Folio if present. Otherwise Add New → Project → import that repository. Choose main and the root directory. Clear old web-only build, output, install and root overrides. Do not add separate projects.
3. Add variables from ENVIRONMENT_SETUP.md. Use a separate isolated environment for previews or restrict them. Confirm database setup beforehand. Choose Deploy. Check build logs for frontend and backend, installed Python wheels and main:app discovery. If Services is unavailable, check team support and the current CLI before proceeding. Do not silently fall back to split hosting.
4. Confirm /, /dashboard and /screening show the sign-in shell. Run the following from PowerShell with the actual origin.

~~~powershell
$site = "https://YOUR-APP.vercel.app"
Invoke-RestMethod "$site/api/health"
Invoke-RestMethod "$site/api/health/ready"
curl.exe -i -X POST "$site/api/internal/process-jobs"
~~~

Expect up, ready and 401 respectively once deployment protection permits the request. Confirm /api/v1/auth/me rejects missing credentials. Check browser Network for one /api/v1 prefix on the production origin. Use that origin in Supabase URL Configuration and Vault. Configure Cron last. Follow CLIENT_DEMO_GUIDE.md and inspect private Storage. If a release fails, disable the schedule and restore the previous deployment. Retain schema and records.


## Preview with public settings only

Keep server credentials scoped to Production. On a Preview without DATABASE_URL, GET /api/health reports process liveness. Readiness, workspace and worker endpoints return 503. Run authenticated tests from the local cloud build against the designated Folio project. Run npm ci before building so Next can collect same-origin reader assets. Keep the Python dependency list in apps/api/requirements.txt and lint settings in ruff.toml. A lint-only pyproject.toml caused Vercel to skip the requirements file.
