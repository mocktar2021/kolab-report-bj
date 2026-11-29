-- =============================================================================
-- KRB-287: the read-only operator page (/fr/operateur)
--
-- One page for the operator: sign-ups, organizations and their plan,
-- payments, and AI cost. It reads every customer's data, so:
--
-- * No service-role client. The page calls the operator_* functions below
--   as the signed-in user. Each one is security definer and starts with
--   private.operator_check(), which refuses anyone not listed in
--   private.operators and any session that has not passed MFA (aal2).
-- * private.operators gets no rows here: the repo is public. The operator
--   adds their own user id in the SQL editor of each project
--   (docs/operations/operator-page.md). The local seed adds a test operator.
-- * The functions return counts, names, owner e-mails, plans and amounts.
--   Never a report title, a section, a draft or a file.
-- * operator_summary(), the first call of the page, writes an operator_view
--   row in private.audit_events.
--
-- Days and months are UTC, like the daily AI cost alert.
-- =============================================================================

create table if not exists private.operators (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  note        text check (char_length(note) <= 200),
  created_at  timestamptz not null default now()
);

alter table private.operators enable row level security;
revoke all on private.operators from public, anon, authenticated, service_role;

alter table private.audit_events drop constraint if exists audit_events_action_check;
alter table private.audit_events add constraint audit_events_action_check
  check (action in (
    'report_deleted', 'workspace_deleted', 'organization_deleted', 'organization_transferred',
    'section_deleted', 'operator_view'
  ));

-- True when the caller is an operator, whatever the session's level. The app
-- reads it to decide between the page, the code prompt and a 404.
create or replace function public.is_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.operators o where o.user_id = (select auth.uid()));
$$;

-- Raises unless the caller is an operator and the session passed MFA.
create or replace function private.operator_check()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.operators o where o.user_id = (select auth.uid()))
     or coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
end;
$$;

-- Counts at the top of the page. Records the view.
create or replace function public.operator_summary()
returns table (
  total_accounts        bigint,
  unconfirmed_accounts  bigint,
  organizations         bigint,
  paid_this_month_xof   bigint,
  stuck_purchases       bigint,
  review_purchases      bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  month_from timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
begin
  perform private.operator_check();

  insert into private.audit_events (action, actor_id, details)
  values ('operator_view', (select auth.uid()), '{}');

  return query select
    (select count(*) from auth.users),
    (select count(*) from auth.users u where u.email_confirmed_at is null),
    (select count(*) from public.organizations),
    (select coalesce(sum(p.amount_xof), 0)::bigint from public.billing_purchases p
      where p.status = 'paid' and p.paid_at >= month_from),
    -- Still pending an hour after the owner left for the payment page.
    (select count(*) from public.billing_purchases p
      where p.status = 'pending' and p.created_at < now() - interval '1 hour'),
    (select count(*) from public.billing_purchases p where p.status = 'review');
end;
$$;

-- New accounts per UTC day over the last p_days days, today included. Days
-- without a sign-up come back with 0.
create or replace function public.operator_signups(p_days integer)
returns table (day date, accounts bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  first_day date;
begin
  perform private.operator_check();
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'p_days must be between 1 and 366' using errcode = '22023';
  end if;
  first_day := (now() at time zone 'utc')::date - (p_days - 1);

  return query
  select d::date, count(u.id)
  from generate_series(first_day, (now() at time zone 'utc')::date, interval '1 day') d
  left join auth.users u on (u.created_at at time zone 'utc')::date = d::date
  group by d
  order by d;
end;
$$;

-- Organizations, newest first, with their owner, size, plan and last change.
-- source tells a paid plan from a trial, a launch period or a manual grant.
create or replace function public.operator_organizations()
returns table (
  organization_id  uuid,
  name             text,
  created_at       timestamptz,
  owner_name       text,
  owner_email      text,
  members          bigint,
  reports          bigint,
  state            text,
  plan             text,
  source           text,
  ends_at          timestamptz,
  last_activity    timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.operator_check();

  return query
  select
    o.id,
    o.name,
    o.created_at,
    p.full_name,
    p.email,
    (select count(distinct m.user_id) from public.workspace_members m
      join public.workspaces w on w.id = m.workspace_id where w.organization_id = o.id),
    (select count(*) from public.reports r
      join public.workspaces w on w.id = r.workspace_id where w.organization_id = o.id),
    a.state,
    a.plan,
    a.source,
    a.ends_at,
    greatest(
      (select max(r.updated_at) from public.reports r
        join public.workspaces w on w.id = r.workspace_id where w.organization_id = o.id),
      (select max(s.updated_at) from public.report_sections s
        join public.workspaces w on w.id = s.workspace_id where w.organization_id = o.id)
    )
  from public.organizations o
  left join public.profiles p on p.id = o.owner_id
  left join lateral private.billing_access(o.id, null, now()) a on true
  order by o.created_at desc
  limit 500;
end;
$$;

-- Purchases of the last p_days days, newest first.
create or replace function public.operator_payments(p_days integer)
returns table (
  purchase_id        uuid,
  organization_name  text,
  offer_label        text,
  amount_xof         bigint,
  status             text,
  method             text,
  created_at         timestamptz,
  paid_at            timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.operator_check();
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'p_days must be between 1 and 366' using errcode = '22023';
  end if;

  return query
  select bp.id, o.name, bp.offer_label, bp.amount_xof::bigint, bp.status, bp.method, bp.created_at, bp.paid_at
  from public.billing_purchases bp
  left join public.organizations o on o.id = bp.organization_id
  where bp.created_at >= now() - make_interval(days => p_days)
  order by bp.created_at desc
  limit 500;
end;
$$;

-- Every AI call that costs: section drafts, templates written with the AI
-- and plan imports, the same three tables as claim_ai_daily_cost_alert.
create or replace function private.operator_ai_calls(p_from timestamptz)
returns table (workspace_id uuid, created_at timestamptz, cost numeric, is_draft boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.workspace_id, g.created_at, coalesce(g.cost_estimate, 0), true
  from public.ai_generations g where g.created_at >= p_from
  union all
  select c.workspace_id, c.created_at, coalesce(c.cost_estimate, 0), false
  from public.prompt_assist_calls c where c.created_at >= p_from
  union all
  select c.workspace_id, c.created_at, coalesce(c.cost_estimate, 0), false
  from public.plan_import_calls c where c.created_at >= p_from;
$$;

-- Section drafts and AI cost in USD per UTC day over the last p_days days.
create or replace function public.operator_ai_by_day(p_days integer)
returns table (day date, drafts bigint, cost_usd numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  first_day date;
begin
  perform private.operator_check();
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'p_days must be between 1 and 366' using errcode = '22023';
  end if;
  first_day := (now() at time zone 'utc')::date - (p_days - 1);

  return query
  select d::date, count(*) filter (where c.is_draft), coalesce(sum(c.cost), 0)
  from generate_series(first_day, (now() at time zone 'utc')::date, interval '1 day') d
  left join private.operator_ai_calls(first_day::timestamp at time zone 'utc') c
    on (c.created_at at time zone 'utc')::date = d::date
  group by d
  order by d;
end;
$$;

-- The p_limit organizations whose AI cost the most since the start of the
-- UTC month.
create or replace function public.operator_ai_top_organizations(p_limit integer)
returns table (organization_id uuid, name text, drafts bigint, cost_usd numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  month_from timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
begin
  perform private.operator_check();
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'p_limit must be between 1 and 50' using errcode = '22023';
  end if;

  return query
  select o.id, o.name, count(*) filter (where c.is_draft), sum(c.cost)
  from private.operator_ai_calls(month_from) c
  join public.workspaces w on w.id = c.workspace_id
  join public.organizations o on o.id = w.organization_id
  group by o.id, o.name
  order by sum(c.cost) desc, o.name
  limit p_limit;
end;
$$;

-- Functions get EXECUTE for PUBLIC when they are created. The private ones
-- only run inside the public ones, as their owner.
revoke all on function private.operator_check() from public, anon, authenticated;
revoke all on function private.operator_ai_calls(timestamptz) from public, anon, authenticated;

revoke all on function public.is_operator() from public, anon;
revoke all on function public.operator_summary() from public, anon;
revoke all on function public.operator_signups(integer) from public, anon;
revoke all on function public.operator_organizations() from public, anon;
revoke all on function public.operator_payments(integer) from public, anon;
revoke all on function public.operator_ai_by_day(integer) from public, anon;
revoke all on function public.operator_ai_top_organizations(integer) from public, anon;

grant execute on function public.is_operator() to authenticated;
grant execute on function public.operator_summary() to authenticated;
grant execute on function public.operator_signups(integer) to authenticated;
grant execute on function public.operator_organizations() to authenticated;
grant execute on function public.operator_payments(integer) to authenticated;
grant execute on function public.operator_ai_by_day(integer) to authenticated;
grant execute on function public.operator_ai_top_organizations(integer) to authenticated;
