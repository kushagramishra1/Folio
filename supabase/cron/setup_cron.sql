-- Enable pg_cron, pg_net and Vault first. Re-run to update the interval.
create schema if not exists folio_private;
revoke all on schema folio_private from public,anon,authenticated;
create table if not exists folio_private.requests(id bigint primary key, submitted timestamptz default now());
create or replace function folio_private.dispatch() returns void language plpgsql security invoker
set search_path = '' as $$
declare origin text; secret text; bypass text; request_id bigint;
begin
 select decrypted_secret into origin from vault.decrypted_secrets where name='FOLIO_URL';
 select decrypted_secret into secret from vault.decrypted_secrets where name='CRON_SECRET';
 select decrypted_secret into bypass from vault.decrypted_secrets where name='VERCEL_BYPASS';
 if origin is null or origin !~ '^https://[a-zA-Z0-9.-]+$' or coalesce(length(secret),0)<32 then
   raise exception 'Check Folio Vault configuration';
 end if;
 select net.http_post(url:=origin||'/api/internal/process-jobs',
   headers:=jsonb_strip_nulls(jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json','x-vercel-protection-bypass',bypass)),
   body:='{}'::jsonb,timeout_milliseconds:=175000) into request_id;
 insert into folio_private.requests(id) values(request_id);
 delete from folio_private.requests where submitted<now()-interval '1 day';
end $$;
revoke all on function folio_private.dispatch() from public,anon,authenticated;
select cron.schedule('folio-jobs','* * * * *','select folio_private.dispatch()');
select cron.alter_job(jobid, active:=exists (
  select 1 from vault.decrypted_secrets where name='FOLIO_URL' and decrypted_secret ~ '^https://[a-zA-Z0-9.-]+$'
)) from cron.job where jobname='folio-jobs';
