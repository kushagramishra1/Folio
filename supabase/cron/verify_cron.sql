select jobid,schedule,active from cron.job where jobname='folio-jobs';
select submitted,id,status_code,timed_out,
case when status_code between 200 and 299 then 'accepted' when status_code is null and submitted>now()-interval '3 minutes' then 'pending' else 'check deployment and auth' end as outcome
from folio_private.requests r left join net._http_response h using(id) order by submitted desc limit 20;
