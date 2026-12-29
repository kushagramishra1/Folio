# Running migrations

Back up any prior database and originals first. Never target an existing unrelated schema. Put both URLs in a protected local environment. Use Connect → ORMs or connection strings. Replace only the password placeholder with a percent-encoded password once. Preserve all already encoded characters. Use the pooler username exactly as shown.

~~~powershell
Set-Location apps/api
$python = "..\..\.venv\Scripts\python.exe"
& $python -m alembic current
& $python -m alembic heads
& $python -m alembic upgrade head
& $python -m alembic current
& $python scripts/check_database.py
Set-Location ../..
~~~

Expect 003 as the only head. Stop on any error. No runtime request runs migrations. Apply the SQL files in SUPABASE_SETUP.md. The diagnostic checks the client TLS connection via Psycopg. Behind a pooler pg_stat_ssl measures a different connection. Hosted Psycopg requires SSL, disables automatic prepared statements and uses NullPool. See [pooler guidance](https://supabase.com/docs/guides/database/connecting-to-postgres).

Alembic keeps the original UUID strings, UTC timestamps, composite foreign keys and JSON criteria, extractions and reports. Roles own immutable versions, documents are unique per workspace and digest, applications per role/document, results per application/version. Events keep history including decisions and criteria references. Revision 003 adds profiles, settings, assignments, staging tickets, generated report references and queue/document indexes. Supabase SQL handles platform resources only.

## Existing users

Keep the old local installation and an encrypted backup available until cutover is verified. Alembic does not import SQLite data into a new project. Export reviewed records separately, exclude local password hashes and sessions, and verify each person's identity before mapping local IDs to verified Auth UUIDs. Obtain each workspace owner's approval for memberships. Invite the verified accounts or import the reviewed mapping in a staging transaction, preserving original actor IDs in audit history. Copy originals to tenant-specific Storage keys and compare SHA-256 digests, counts, historical decisions and role versions before switching users. Test sign-in in both environments. Roll back by restoring the previous app configuration and snapshot. No automatic account matching, deletion or history rewrite is performed.
