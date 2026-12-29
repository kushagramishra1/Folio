-- Browser data access goes through FastAPI only. Even accidental grants remain denied.
begin;
do $policies$
declare t text;
begin
 foreach t in array array['organizations','users','sessions','members','clients','roles','versions','documents','applications','jobs','results','events','shares','assignments','profiles','organization_settings','upload_tickets','artifacts','alembic_version'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public, anon, authenticated',t);
   execute format('drop policy if exists folio_private on public.%I',t);
   execute format('create policy folio_private on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',t);
 end loop;
end $policies$;
commit;
