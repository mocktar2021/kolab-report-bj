begin;
\ir fixtures.psql
select plan(63);

-- Version history of a section's text (KRB-247). What a save, an accepted
-- AI draft and a restore add, who reads the history, pruning, the final
-- report, and what goes with a deletion.

create temp table kept (name text primary key, at timestamptz);
grant all on kept to authenticated, anon;

create or replace function pg_temp.keep(name text, at timestamptz) returns void
language sql as $$ insert into kept values (name, at) on conflict (name) do update set at = excluded.at $$;

create or replace function pg_temp.kept(name text) returns timestamptz
language sql as $$ select at from kept where kept.name = $1 $$;

-- The text version of a section, and its versions, whoever asks.
create or replace function pg_temp.version_of(section uuid) returns timestamptz
language sql security definer as $$ select content_updated_at from public.report_sections where id = section $$;

create or replace function pg_temp.stored(section uuid) returns integer
language sql security definer as $$
  select count(*)::integer from public.report_section_versions where section_id = section
$$;

-- The id of a section's nth newest version, 1 being the newest.
create or replace function pg_temp.nth(section uuid, n integer) returns uuid
language sql security definer as $$
  select id from public.report_section_versions where section_id = section
  order by saved_at desc, id desc offset n - 1 limit 1
$$;

-- The versions of a section the current user reads.
create or replace function pg_temp.seen(section uuid) returns integer
language sql as $$ select count(*)::integer from public.report_section_versions where section_id = section $$;

grant execute on all functions in schema pg_temp to authenticated, anon;

-- Schema and privileges ----------------------------------------------------------
select has_table('public', 'report_section_versions', 'sections keep the history of their text');
select ok((select relrowsecurity from pg_class where oid = 'public.report_section_versions'::regclass),
  'row level security is on');
select results_eq(
  $$select con.confrelid::regclass::text, con.confdeltype::text
    from pg_constraint con
    where con.conrelid = 'public.report_section_versions'::regclass and con.contype = 'f'
    order by 1$$,
  $$values ('profiles', 'n'), ('report_sections', 'c'), ('reports', 'c')$$,
  'versions go with their section and report, and lose their author when the account goes');
select ok(
  not has_function_privilege('authenticated', 'private.write_section_content(uuid, text, timestamptz, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.keep_section_version(public.report_sections, text)', 'execute'),
  'signed-in users cannot call the helpers that write versions');
select ok(
  has_function_privilege('authenticated', 'public.restore_section_version(uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.restore_section_version(uuid, timestamptz)', 'execute'),
  'signed-in users restore, visitors do not');

select pg_temp.act_as('owner');
select throws_ok(
  $$insert into public.report_section_versions (workspace_id, report_id, section_id, content, source)
    values (pg_temp.id('w1'), pg_temp.id('r1'), pg_temp.id('s1'), 'Faux', 'save')$$,
  '42501', null, 'not even an owner adds a version directly');
select throws_ok($$update public.report_section_versions set content = 'Retouche'$$,
  '42501', null, 'nor changes one');
select throws_ok($$delete from public.report_section_versions$$,
  '42501', null, 'nor deletes one');

select pg_temp.act_as_anon();
select throws_ok($$select * from public.report_section_versions$$,
  '42501', null, 'visitors read no history');

-- Saving ---------------------------------------------------------------------------
select pg_temp.act_as_server();
select is(pg_temp.stored(pg_temp.id('s1')), 0, 'a section with no text has no version');
select pg_temp.keep('start', pg_temp.version_of(pg_temp.id('s1')));

select pg_temp.act_as('expert');
select public.save_section_content(pg_temp.id('s1'), 'Premier jet', pg_temp.version_of(pg_temp.id('s1')));
select results_eq(
  $$select content, saved_by, source, saved_at from public.report_section_versions
    where section_id = pg_temp.id('s1')$$,
  $$values ('Premier jet'::text, pg_temp.id('expert'), 'save'::text, pg_temp.version_of(pg_temp.id('s1')))$$,
  'a save adds a version with the text, its author and the new text version');

select public.save_section_content(pg_temp.id('s1'), 'Deuxième jet', pg_temp.version_of(pg_temp.id('s1')));
select results_eq(
  $$select content from public.report_section_versions where section_id = pg_temp.id('s1') order by saved_at$$,
  $$values ('Premier jet'), ('Deuxième jet')$$,
  'a second save adds a second version and keeps the first');

select public.save_section_content(pg_temp.id('s1'), 'Deuxième jet', pg_temp.version_of(pg_temp.id('s1')));
select is(pg_temp.stored(pg_temp.id('s1')), 2, 'a save that leaves the text as it was adds no version');

select throws_ok(
  $$select public.save_section_content(pg_temp.id('s1'), 'Texte perime', pg_temp.kept('start'))$$,
  '40001', null, 'a save over a newer text is refused');
select is(pg_temp.stored(pg_temp.id('s1')), 2, 'and adds no version');

select public.save_section_content(pg_temp.id('s1'), '   ', pg_temp.version_of(pg_temp.id('s1')));
select ok(
  (select content is null from public.report_section_versions where id = pg_temp.nth(pg_temp.id('s1'), 1)),
  'clearing the text adds an empty version');

select pg_temp.act_as('admin');
select public.save_section_content(pg_temp.id('s1'), 'Relu par l''admin', pg_temp.version_of(pg_temp.id('s1')));
select is(
  (select saved_by from public.report_section_versions where id = pg_temp.nth(pg_temp.id('s1'), 1)),
  pg_temp.id('admin'), 'each version names the person who saved it');

-- Who reads the history ------------------------------------------------------------
select pg_temp.act_as('outsider');
select public.save_section_content(pg_temp.id('s4'), 'Synthese B', pg_temp.version_of(pg_temp.id('s4')));

select pg_temp.act_as('expert');
select is(pg_temp.seen(pg_temp.id('s1')), 4, 'the assigned expert reads the history of their section');
select results_eq(
  $$select distinct workspace_id from public.report_section_versions$$,
  $$values (pg_temp.id('w1'))$$,
  'and nothing from another workspace');
select pg_temp.act_as('expert2');
select is(pg_temp.seen(pg_temp.id('s1')), 4,
  'another expert reads the history of a section they can read, like its text');
select pg_temp.act_as('viewer');
select is(pg_temp.seen(pg_temp.id('s1')), 4, 'so does a viewer');
select pg_temp.act_as('outsider');
select is(pg_temp.seen(pg_temp.id('s1')), 0, 'another workspace reads none of it');
select is(pg_temp.seen(pg_temp.id('s4')), 1, 'and reads its own');
select pg_temp.act_as('stranger');
select is((select count(*)::integer from public.report_section_versions), 0, 'a user with no workspace reads nothing');

-- Accepting an AI draft --------------------------------------------------------------
select pg_temp.act_as_server();
insert into public.ai_generations (workspace_id, section_id, requested_by, prompt_version_id, output_schema,
  schema_version, provider, model, estimated_tokens, status, output, completed_at)
values (pg_temp.id('w1'), pg_temp.id('s1'), pg_temp.id('expert'), pg_temp.id('p_global'), 'section_draft',
  1, 'mock', 'mock', 100, 'succeeded', '{"content": "Brouillon"}', now())
returning id as draft_id \gset

select pg_temp.act_as('expert');
select lives_ok(
  format('select public.accept_ai_generation(%L, %L, 3, pg_temp.version_of(pg_temp.id(%L)))',
    :'draft_id', 'Texte du brouillon', 's1'),
  'the expert accepts an AI draft');
select results_eq(
  $$select content, saved_by, source, saved_at = pg_temp.version_of(pg_temp.id('s1'))
    from public.report_section_versions where id = pg_temp.nth(pg_temp.id('s1'), 1)$$,
  $$values ('Texte du brouillon'::text, pg_temp.id('expert'), 'ai_accept'::text, true)$$,
  'the accepted draft is a version, named after the person who accepted it');
select is(pg_temp.stored(pg_temp.id('s1')), 5, 'one version per accepted draft');

-- Restoring ---------------------------------------------------------------------------
select pg_temp.act_as_server();
create temp table before_restore as
  select id from public.report_section_versions where section_id = pg_temp.id('s1');
select pg_temp.keep('before', pg_temp.version_of(pg_temp.id('s1')));

select pg_temp.act_as('expert');
select lives_ok(
  $$select pg_temp.keep('restored',
    public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 5), pg_temp.version_of(pg_temp.id('s1'))))$$,
  'the expert restores the first version');
select results_eq(
  $$select content, status::text from public.report_sections where id = pg_temp.id('s1')$$,
  $$values ('Premier jet', 'in_progress')$$,
  'the section has the text of that version again');
select is(pg_temp.version_of(pg_temp.id('s1')), pg_temp.kept('restored'), 'the restore returns the new text version');
select results_eq(
  $$select content, saved_by, source from public.report_section_versions
    where id = pg_temp.nth(pg_temp.id('s1'), 1)$$,
  $$values ('Premier jet'::text, pg_temp.id('expert'), 'restore'::text)$$,
  'the restore is a new version, with its author');

select pg_temp.act_as_server();
select is(
  (select count(*)::integer from before_restore b
   where exists (select 1 from public.report_section_versions v where v.id = b.id)),
  5, 'every version in between stays');
select is(pg_temp.stored(pg_temp.id('s1')), 6, 'restoring adds one version and deletes none');

select pg_temp.act_as('expert');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), pg_temp.kept('before'))$$,
  '40001', null, 'a restore over a newer text is refused, like a save');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), null)$$,
  '40001', null, 'a restore without a text version is refused');
select throws_ok(
  $$select public.restore_section_version(gen_random_uuid(), pg_temp.version_of(pg_temp.id('s1')))$$,
  'P0002', null, 'an unknown version is reported as missing');
select pg_temp.act_as('expert2');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), pg_temp.version_of(pg_temp.id('s1')))$$,
  '42501', null, 'another expert reads the history but cannot restore it');
select pg_temp.act_as('viewer');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), pg_temp.version_of(pg_temp.id('s1')))$$,
  '42501', null, 'nor can a viewer');
select pg_temp.act_as('outsider');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), pg_temp.version_of(pg_temp.id('s1')))$$,
  'P0002', null, 'another workspace does not see the version');
select pg_temp.act_as_anon();
select throws_ok(
  $$select public.restore_section_version(gen_random_uuid(), now())$$,
  '42501', null, 'visitors cannot call it');

select pg_temp.act_as('expert');
select lives_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 1), pg_temp.version_of(pg_temp.id('s1')))$$,
  'restoring the current text goes through');
select is(pg_temp.stored(pg_temp.id('s1')), 6, 'and adds no version');

select lives_ok(
  $$select public.restore_section_version(
      (select id from public.report_section_versions where section_id = pg_temp.id('s1') and content is null),
      pg_temp.version_of(pg_temp.id('s1')))$$,
  'the expert restores the empty version');
select results_eq(
  $$select content, status::text from public.report_sections where id = pg_temp.id('s1')$$,
  $$values (null::text, 'in_progress')$$,
  'restoring an empty version clears the section, like an empty save');

-- Pruning ------------------------------------------------------------------------------
select pg_temp.act_as_server();
-- s2: 60 versions older than 90 days, "Ancien 1" the newest of them.
insert into public.report_section_versions (workspace_id, report_id, section_id, content, saved_by, saved_at, source)
select pg_temp.id('w1'), pg_temp.id('r1'), pg_temp.id('s2'), 'Ancien ' || n, pg_temp.id('expert2'),
  now() - interval '100 days' - make_interval(mins => n), 'save'
from generate_series(1, 60) n;
-- s3: 60 versions of the last 90 days, and 10 older ones.
insert into public.report_section_versions (workspace_id, report_id, section_id, content, saved_by, saved_at, source)
select pg_temp.id('w1'), pg_temp.id('r1'), pg_temp.id('s3'), 'Récent ' || n, pg_temp.id('admin'),
  now() - interval '10 days' - make_interval(mins => n), 'save'
from generate_series(1, 60) n
union all
select pg_temp.id('w1'), pg_temp.id('r1'), pg_temp.id('s3'), 'Vieux ' || n, pg_temp.id('admin'),
  now() - interval '100 days' - make_interval(mins => n), 'save'
from generate_series(1, 10) n;
-- s4: 3 versions older than 90 days, next to the one saved above.
insert into public.report_section_versions (workspace_id, report_id, section_id, content, saved_by, saved_at, source)
select pg_temp.id('w2'), pg_temp.id('r2'), pg_temp.id('s4'), 'Ancienne synthese ' || n, pg_temp.id('outsider'),
  now() - interval '200 days' - make_interval(days => n), 'save'
from generate_series(1, 3) n;

select pg_temp.act_as('expert2');
select public.save_section_content(pg_temp.id('s2'), 'Analyse revue', pg_temp.version_of(pg_temp.id('s2')));
select is(pg_temp.stored(pg_temp.id('s2')), 50, 'past 90 days, a section keeps its last 50 versions');
select pg_temp.act_as_server();
select results_eq(
  $$select content from public.report_section_versions where section_id = pg_temp.id('s2') order by saved_at limit 1$$,
  $$values ('Ancien 49')$$,
  'the oldest go first');

select pg_temp.act_as('admin');
select public.save_section_content(pg_temp.id('s3'), 'Annexes', pg_temp.version_of(pg_temp.id('s3')));
select is(pg_temp.stored(pg_temp.id('s3')), 61, 'every version of the last 90 days stays, even past 50');
select pg_temp.act_as_server();
select is(
  (select count(*)::integer from public.report_section_versions
   where section_id = pg_temp.id('s3') and saved_at < now() - interval '90 days'),
  0, 'older versions outside the last 50 go');

select pg_temp.act_as('outsider');
select public.save_section_content(pg_temp.id('s4'), 'Synthese B revue', pg_temp.version_of(pg_temp.id('s4')));
select is(pg_temp.stored(pg_temp.id('s4')), 5, 'a version older than 90 days stays while it is among the last 50');
select is(pg_temp.stored(pg_temp.id('s1')), 7, 'pruning touches only the section that was saved');

-- A final report ------------------------------------------------------------------------
select pg_temp.act_as_server();
update public.reports set status = 'final' where id = pg_temp.id('r1');
insert into public.ai_generations (workspace_id, section_id, requested_by, prompt_version_id, output_schema,
  schema_version, provider, model, estimated_tokens, status, output, completed_at)
values (pg_temp.id('w1'), pg_temp.id('s1'), pg_temp.id('expert'), pg_temp.id('p_global'), 'section_draft',
  1, 'mock', 'mock', 100, 'succeeded', '{"content": "Brouillon tardif"}', now())
returning id as late_draft_id \gset

select pg_temp.act_as('expert');
select is(pg_temp.seen(pg_temp.id('s1')), 7, 'the history of a final report can still be read');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 2), pg_temp.version_of(pg_temp.id('s1')))$$,
  'KR020', null, 'a final report refuses a restore');
select throws_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 1), pg_temp.version_of(pg_temp.id('s1')))$$,
  'KR020', null, 'even of the current text');
select throws_ok(
  $$select public.save_section_content(pg_temp.id('s1'), 'Apres coup', pg_temp.version_of(pg_temp.id('s1')))$$,
  'KR020', null, 'and a save that changes the text');
select throws_ok(
  format('select public.accept_ai_generation(%L, %L, 0, null)', :'late_draft_id', 'Brouillon tardif'),
  'KR020', null, 'and an AI draft');
select lives_ok(
  $$select public.save_section_content(pg_temp.id('s1'), '', pg_temp.version_of(pg_temp.id('s1')))$$,
  'a save that changes nothing still answers');
select is(pg_temp.stored(pg_temp.id('s1')), 7, 'none of them adds a version');

select pg_temp.act_as_server();
update public.reports set status = 'draft' where id = pg_temp.id('r1');
select pg_temp.act_as('expert');
select lives_ok(
  $$select public.restore_section_version(pg_temp.nth(pg_temp.id('s1'), 4), pg_temp.version_of(pg_temp.id('s1')))$$,
  'once an owner reopens the report, the expert restores again');
select is((select content from public.report_sections where id = pg_temp.id('s1')), 'Relu par l''admin',
  'with the text of the version chosen');

-- Deletions ------------------------------------------------------------------------------
select pg_temp.act_as_server();
delete from auth.users where id = pg_temp.id('expert2');
select is(
  (select count(*)::integer from public.report_section_versions where section_id = pg_temp.id('s2') and saved_by is null),
  50, 'when an author deletes their account, their versions stay with no author');

delete from public.report_sections where id = pg_temp.id('s3');
select is(pg_temp.stored(pg_temp.id('s3')), 0, 'deleting a section deletes its versions');
delete from public.reports where id = pg_temp.id('r2');
select is(pg_temp.stored(pg_temp.id('s4')), 0, 'deleting a report deletes the versions of its sections');
delete from public.workspaces where id = pg_temp.id('w1');
select is(
  (select count(*)::integer from public.report_section_versions where workspace_id = pg_temp.id('w1')),
  0, 'deleting a workspace deletes its versions');

select * from finish();
rollback;
