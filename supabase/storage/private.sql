begin;
insert into storage.buckets(id,name,public,file_size_limit)
values ('resumes','resumes',false,8388608),('candidate-documents','candidate-documents',false,8388608),('reports','reports',false,16777216)
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit;
drop policy if exists folio_private_objects on storage.objects;
create policy folio_private_objects on storage.objects as restrictive for all to anon,authenticated
using (bucket_id not in ('resumes','candidate-documents','reports'))
with check (bucket_id not in ('resumes','candidate-documents','reports'));
commit;
