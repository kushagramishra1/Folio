# Supabase setup

1. Sign into [Supabase](https://supabase.com/dashboard), choose New project, select an organization with free capacity, choose a nearby region and generate a unique database password. Save it in a password manager. Stop if the dashboard requires a paid upgrade. Use a dedicated project.
2. In Connect, copy the project URL and the transaction and session pooler URIs separately. In Project Settings → API Keys copy the publishable key. Create a named server secret key and save it privately. Never copy that key into a client variable.
3. Fill the environment using ENVIRONMENT_SETUP.md. Run DATABASE_MIGRATION.md from the repository root. Apply scripts to the same project in this order.

|File|Purpose|Where to execute|Order|
|---|---|---|---|
|apps/api/migrations/versions/001 through 003 (revision IDs)|Application tables, grants and indexes|PowerShell via Alembic upgrade head|1|
|supabase/policies/rls_policies.sql|Restrict direct CRUD|Dashboard SQL Editor as project owner|2|
|supabase/storage/private.sql|Private buckets and object restrictions|SQL Editor|3|
|supabase/cron/setup_cron.sql|Install schedule after deployment and Vault setup|SQL Editor|4|
|supabase/cron/verify_cron.sql|Check HTTP outcomes|SQL Editor|5|
|supabase/cron/remove_cron.sql|Disable schedule|SQL Editor only when disabling|Optional|

4. Configure email, deploy, then configure Vault and Cron. Use synthetic records for acceptance. Keep the Data API disabled for application tables if you do not need it. SQLAlchemy uses a trusted database connection. Direct browser CRUD is denied for every application table. Membership and assignment checks run in FastAPI.

|Setting|Location|Required value|Status|
|---|---|---|---|
|Connection|Connect|Transaction 6543 and session 5432|Requires credentials|
|Auth|Authentication|Email confirmation, six digits, asymmetric signing|Requires manual configuration|
|SMTP|Authentication|Verified sender|Requires manual configuration|
|Tables|SQL Editor|003 and restrictive policies|Implemented and verified|
|Storage|Storage|Three private buckets|Implemented and verified|
|Vault|Database|FOLIO_URL and CRON_SECRET|Secret installed. URL pending|
|Schedule|Cron|folio-jobs every minute|Requires manual configuration|

Verify the schema in SQL Editor with the query below. All listed Folio tables should have RLS and neither browser role should have SELECT. Create two accounts and test that using account A's session with organization B's X-Workspace gets 403. Repeat with insert, update, delete and download attempts. A direct database test is in apps/api/scripts/verify_postgres.py for disposable loopback clusters only.

~~~sql
select tablename,rowsecurity,
has_table_privilege('anon',format('public.%I',tablename),'select') as guest_read,
has_table_privilege('authenticated',format('public.%I',tablename),'select') as user_read
from pg_tables where schemaname='public';
~~~
