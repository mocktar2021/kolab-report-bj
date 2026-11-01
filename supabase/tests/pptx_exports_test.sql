-- The slide deck format (KRB-249): report_exports and the "exports" bucket
-- take "pptx", and still refuse any other format.
begin;
\ir fixtures.psql
select plan(5);

select pg_temp.act_as_server();

select is(
  (select allowed_mime_types from storage.buckets where id = 'exports'),
  array[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ],
  'the exports bucket takes .docx, PDF and .pptx files');

select lives_ok(
  $$insert into public.report_exports (workspace_id, report_id, format, file_name, status, storage_path, size_bytes, section_count, finished_at)
    values (pg_temp.id('w1'), pg_temp.id('r1'), 'pptx', 'rapport-a.pptx', 'ready',
            pg_temp.id('w1') || '/' || pg_temp.id('r1') || '/deck.pptx', 4800, 3, now())$$,
  'a .pptx export can be recorded');

select throws_ok(
  $$insert into public.report_exports (workspace_id, report_id, format, file_name)
    values (pg_temp.id('w1'), pg_temp.id('r1'), 'xlsx', 'rapport-a.xlsx')$$,
  '23514', null,
  'another format is still refused');

select isnt(
  (select export_id from public.claim_report_export(pg_temp.id('r1'), pg_temp.id('admin'), 'pptx', 'rapport-a.pptx', 10, false)),
  null,
  'an admin can claim a .pptx export');

select is(
  (select format from public.report_exports where file_name = 'rapport-a.pptx' and status = 'pending'),
  'pptx',
  'the claimed export is recorded as pptx');

select * from finish();
rollback;
