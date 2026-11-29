begin;
\ir fixtures.psql
select plan(30);

-- KRB-287: the operator page's functions. Only a listed operator whose
-- session passed MFA (aal2) gets data. Everyone else gets an error, the
-- operator list stays out of reach, each view leaves one audit row, and no
-- function returns report content.

-- Signed in as `name` with the given assurance level in the JWT.
create or replace function pg_temp.act_as_aal(name text, aal text) returns void
language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(name), 'role', 'authenticated', 'aal', aal)::text, true);
  set local role authenticated;
end;
$$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Data, as postgres: stranger is the operator, three purchases of org_a
-- (paid this month, stuck in pending, in review) and one AI draft of w1.
insert into private.operators (user_id, note) values (pg_temp.id('stranger'), 'pgTAP');

with p as (
  select gen_random_uuid() as id, status, created_at, paid_at, review_reason, amount
  from (values
    ('paid', now(), now(), null, 49000),
    ('pending', now() - interval '2 hours', null, null, 15000),
    ('review', now(), null, 'amount_mismatch', 39000)
  ) v (status, created_at, paid_at, review_reason, amount)
)
insert into public.billing_purchases (id, organization_id, offer, offer_label, catalog_version, terms,
  amount_ht_xof, amount_xof, method, environment, status, review_reason, merchant_reference, created_at, paid_at)
select p.id, pg_temp.id('org_a'), 'cabinet_1m', 'Cabinet (test)', 1, '{}', p.amount, p.amount, 'manual', 'manual',
  p.status, p.review_reason, 'KR-' || p.id::text, p.created_at, p.paid_at
from p;

insert into public.ai_generations (workspace_id, section_id, requested_by, prompt_version_id, output_schema,
  schema_version, provider, model, estimated_tokens, status, output, cost_estimate, completed_at)
values (pg_temp.id('w1'), pg_temp.id('s1'), pg_temp.id('expert'), pg_temp.id('p_global'), 'section_draft',
  1, 'mock', 'mock', 100, 'succeeded', '{"content": "Brouillon confidentiel"}', 0.25, now());

-- The fixtures insert users without created_at, which Supabase Auth
-- always sets. Two of them signed up today.
update auth.users set created_at = now() where id in (pg_temp.id('owner'), pg_temp.id('stranger'));

-- What the page must say, counted as postgres.
create temp table expected as
select
  (select count(*) from auth.users
    where (created_at at time zone 'utc')::date >= (now() at time zone 'utc')::date - 29) as signups_30,
  (select count(*) from auth.users) as total_accounts,
  (select count(*) from auth.users where email_confirmed_at is null) as unconfirmed_accounts,
  (select count(*) from public.organizations) as organizations,
  (select coalesce(sum(amount_xof), 0) from public.billing_purchases
    where status = 'paid' and paid_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') as paid,
  (select count(*) from public.billing_purchases
    where status = 'pending' and created_at < now() - interval '1 hour') as stuck,
  (select count(*) from public.billing_purchases where status = 'review') as review;
grant select on expected to authenticated;

-- Signed out ------------------------------------------------------------------
select pg_temp.act_as_anon();
select throws_ok('select public.is_operator()', '42501', null, 'a visitor cannot ask whether they are an operator');
select throws_ok('select * from public.operator_summary()', '42501', null, 'nor read the summary');
select throws_ok('select * from public.operator_organizations()', '42501', null, 'nor the organizations');

-- A customer, even with MFA --------------------------------------------------------
select pg_temp.act_as_aal('owner', 'aal2');
select is(public.is_operator(), false, 'an owner is not an operator');
select throws_ok('select * from public.operator_summary()', '42501', null, 'a customer gets no summary');
select throws_ok('select * from public.operator_organizations()', '42501', null, 'no organizations');
select throws_ok('select * from public.operator_payments(90)', '42501', null, 'no payments');
select throws_ok('select * from public.operator_signups(30)', '42501', null, 'no sign-ups');
select throws_ok('select * from public.operator_ai_by_day(30)', '42501', null, 'no AI cost');
select throws_ok('select * from public.operator_ai_top_organizations(5)', '42501', null, 'no AI ranking');
select throws_ok('select * from private.operators', '42501', null, 'cannot read the operator list');
select throws_ok($$insert into private.operators (user_id) values (pg_temp.id('owner'))$$,
  '42501', null, 'nor add themselves to it');

-- The operator without MFA -------------------------------------------------------
select pg_temp.act_as_aal('stranger', 'aal1');
select is(public.is_operator(), true, 'the operator is recognised before MFA');
select throws_ok('select * from public.operator_summary()', '42501', null, 'but gets no summary at aal1');
select throws_ok('select * from public.operator_organizations()', '42501', null, 'nor organizations');
select throws_ok('select * from public.operator_payments(90)', '42501', null, 'nor payments');
select pg_temp.act_as('stranger');
select throws_ok('select * from public.operator_summary()', '42501', null, 'a JWT without aal is refused too');

-- The operator with MFA ----------------------------------------------------------
select pg_temp.act_as_aal('stranger', 'aal2');
select results_eq(
  $$select total_accounts, unconfirmed_accounts, organizations, paid_this_month_xof, stuck_purchases,
      review_purchases from public.operator_summary()$$,
  $$select total_accounts, unconfirmed_accounts, organizations, paid::bigint, stuck, review from expected$$,
  'the summary counts accounts, organizations and purchases');
select is((select count(*) from public.operator_signups(30)), 30::bigint, 'one row per day for 30 days');
select is((select sum(accounts)::bigint from public.operator_signups(30)), (select signups_30 from expected),
  'with every sign-up of the 30 days, the two of today included');
select results_eq(
  $$select owner_email, members, reports from public.operator_organizations()
    where organization_id = pg_temp.id('org_a')$$,
  $$values ('owner@kolabreport.test'::text, 5::bigint, 1::bigint)$$,
  'an organization comes with its owner, members and reports');
select is((select count(*) from public.operator_payments(90) where organization_name = 'Cabinet A'), 3::bigint,
  'the purchases of the last 90 days');
select ok((select drafts >= 1 and cost_usd >= 0.25 from public.operator_ai_by_day(30)
  where day = (now() at time zone 'utc')::date), 'today''s drafts and AI cost');
select ok(exists (select 1 from public.operator_ai_top_organizations(5) where name = 'Cabinet A' and cost_usd >= 0.25),
  'the organizations that cost the most this month');
select throws_ok('select * from public.operator_signups(0)', '22023', null, 'the number of days is checked');
select throws_ok('select * from public.operator_ai_top_organizations(500)', '22023', null, 'and the size of the ranking');

-- Audit and shape ----------------------------------------------------------------
select is((select count(*) from public.operator_summary()), 1::bigint, 'a second view of the page');
select pg_temp.act_as_server();
select is(
  (select count(*) from private.audit_events where action = 'operator_view' and actor_id = pg_temp.id('stranger')),
  2::bigint, 'each summary call, so each view of the page, writes one audit row');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'operator\_%' or p.proname = 'is_operator')
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  7::bigint, 'the seven functions are security definer with an empty search_path');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'operator\_%'
      and pg_get_function_result(p.oid) ~* '\m(title|description|content|output|instructions|text_md|raw_output|feedback_comment)\M'),
  0::bigint, 'no function returns report content');

select * from finish();
rollback;
