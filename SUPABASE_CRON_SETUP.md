# Dispatching work

For the configured Folio project, the extensions, Vault secret and disabled schedule already exist. Keep the existing CRON_SECRET. Continue at step 3 and rerun setup_cron.sql after setting FOLIO_URL to activate dispatch.

1. In Database → Extensions enable pg_cron and pg_net. Enable Vault in the dashboard if needed. Use a dedicated project. Restrict access to decrypted secrets and the pg_net request queue.
2. In PowerShell generate 32 random bytes. Copy the resulting secret via the clipboard to Vercel CRON_SECRET and Supabase Vault CRON_SECRET. Avoid shell transcripts and clipboard history. Clear the clipboard afterwards.

~~~powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
[Convert]::ToBase64String($bytes) | Set-Clipboard
~~~

3. Add FOLIO_URL in Vault containing only the stable HTTPS origin with no trailing slash. If Vercel protection applies, enable Settings → Deployment Protection → [Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation), create a project secret and store it as VERCEL_BYPASS in Vault. The request still requires the independent Cron bearer credential.
4. Redeploy after changing Vercel secrets. Confirm unauthenticated POST /api/internal/process-jobs returns 401 when it reaches FastAPI. Run supabase/cron/setup_cron.sql as project owner. The named schedule updates on rerun. Edit the five-field schedule there to change frequency. See [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions).
5. Wait two intervals and run verify_cron.sql. Check HTTP 200 and actual job progression. Cron SQL success alone only confirms dispatch. For 401 or 403 verify both secrets and redeploy, for 404 verify origin and routing, for timeout inspect runtime logs without copying request headers. Non-success leaves queued work for subsequent runs. Expired claims are retried up to the configured limit. Review terminal failures before manual retry. Disable with remove_cron.sql before rotating secrets or pausing the demo.

The processor claims jobs with row locks, commits before extraction or AI, checks attempt numbers on writes and resumes saved extraction/results. Defaults admit two documents per invocation. The budget gates admission and matching, an in-flight parser can overrun it. Do not rely on a background thread surviving the response.
