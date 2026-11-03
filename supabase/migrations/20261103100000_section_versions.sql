-- =============================================================================
-- KolabReport: version history of a section's text (Story KRB-247)
--
-- * report_section_versions keeps every text a section had: who wrote it,
--   when, and how (save, ai_accept or restore). Members read the history of
--   the sections they can read, like report_sections. Nobody writes it
--   directly: save_section_content, accept_ai_generation and the new
--   restore_section_version add a version in the same transaction as the
--   text, through private.write_section_content and
--   private.keep_section_version.
-- * A version is added when the text changes, the same rule as
--   report_sections.content_updated_at: a save that leaves the text as it
--   was adds nothing. saved_at is the section's new content_updated_at, so
--   the newest version is the current text.
-- * restore_section_version saves the text of an older version as a new
--   version, through the save path, conflict check included. It never
--   deletes a version. A final report refuses it (KR020) until an owner
--   reopens it, even when the text would stay the same.
-- * Each write keeps the last 50 versions of the section and every version
--   of the last 90 days: a version goes only when it is older than 90 days
--   and outside the newest 50.
-- * Versions go with their section, report and workspace (foreign keys,
--   KRB-180). When the author's account is deleted, saved_by becomes null
--   and the version stays with the section (KRB-186).
-- * Sections that already have text get one 'save' version of it, dated
--   with its content_updated_at, with no author: nobody knows who wrote it.
--
-- Errors of restore_section_version: P0002 unknown version or one the
-- caller can't see, 42501 not allowed to edit the section, KR020 final
-- report, 40001 the text changed since the page loaded, KR043 read-only
-- workspace.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Versions
-- -----------------------------------------------------------------------------
create table public.report_section_versions (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null,
  report_id     uuid not null,
  section_id    uuid not null,
  -- The text after the write. Null when the save cleared the section.
  content       text check (content is null or char_length(content) <= 100000),
  saved_by      uuid references public.profiles (id) on delete set null,
  -- The section's content_updated_at after the write.
  saved_at      timestamptz not null default clock_timestamp(),
  source        text not null check (source in ('save', 'ai_accept', 'restore')),
  foreign key (section_id, workspace_id)
    references public.report_sections (id, workspace_id) on delete cascade,
  foreign key (report_id, workspace_id)
    references public.reports (id, workspace_id) on delete cascade
);

comment on table public.report_section_versions is
  'Every text of a section, with its author (Story KRB-247). Written by save_section_content, accept_ai_generation and restore_section_version only.';

create index report_section_versions_section_idx
  on public.report_section_versions (section_id, saved_at desc, id desc);
create index report_section_versions_report_idx on public.report_section_versions (report_id);
create index report_section_versions_workspace_idx on public.report_section_versions (workspace_id);
-- The set null of a deleted profile and the account export find their rows through it.
create index report_section_versions_saved_by_idx on public.report_section_versions (saved_by, saved_at);

alter table public.report_section_versions enable row level security;

-- Like the sections: members read the history of the sections they can
-- read. The section is read with the caller's rights, so the history
-- follows the read policy of report_sections if that one changes.
create policy "report_section_versions: section readers read"
  on public.report_section_versions for select to authenticated
  using (
    private.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.report_sections s
      where s.id = report_section_versions.section_id
        and s.workspace_id = report_section_versions.workspace_id
    )
  );

-- Reading only. The functions below write, with the owner's rights.
revoke all on public.report_section_versions from anon, authenticated;
grant select on public.report_section_versions to authenticated;

-- -----------------------------------------------------------------------------
-- Writing a version
-- -----------------------------------------------------------------------------
-- Keeps the text a write just gave the section as its newest version, for
-- the signed-in caller, then prunes the old ones. p_section is the row
-- after the write. Called by the definer functions of this file only.
create or replace function private.keep_section_version(p_section public.report_sections, p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.report_section_versions (workspace_id, report_id, section_id, content, saved_by, saved_at, source)
  values (
    p_section.workspace_id, p_section.report_id, p_section.id, p_section.content,
    (select auth.uid()), p_section.content_updated_at, p_source
  );

  -- The last 50 versions, or 90 days, whichever keeps more. The section row
  -- is locked by the caller, so two writes never prune at the same time.
  delete from public.report_section_versions v
  where v.section_id = p_section.id
    and v.saved_at < now() - interval '90 days'
    and v.id not in (
      select n.id
      from public.report_section_versions n
      where n.section_id = p_section.id
      order by n.saved_at desc, n.id desc
      limit 50
    );
end;
$$;

-- The save path of 20261014100000_master_report.sql, shared by
-- save_section_content and restore_section_version: same checks, same
-- errors and same order, then the text and its version in one step. A save
-- in a final report is refused by guard_final_report when the text changes
-- and changes nothing otherwise. A restore is refused there in both cases.
-- Returns the new text version (content_updated_at).
create or replace function private.write_section_content(
  p_section_id       uuid,
  p_content          text,
  p_expected_version timestamptz,
  p_source           text
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  section public.report_sections;
  saved   public.report_sections;
  new_content text := nullif(btrim(p_content), '');
begin
  select * into section from public.report_sections s where s.id = p_section_id for update;
  if not found or not private.is_workspace_member(section.workspace_id) then
    raise exception 'Section introuvable' using errcode = 'P0002';
  end if;
  if not private.can_edit_section(section.id) then
    raise exception 'Seules les personnes qui rédigent la section peuvent modifier son texte'
      using errcode = '42501';
  end if;
  if p_source = 'restore' and not private.section_is_open(section.id) then
    raise exception 'Ce rapport est final : un propriétaire doit le repasser en brouillon pour le modifier'
      using errcode = 'KR020';
  end if;
  if p_content is not null and char_length(p_content) > 100000 then
    raise exception 'Le texte d''une section compte au plus 100 000 caractères' using errcode = '22023';
  end if;
  if p_expected_version is null or section.content_updated_at <> p_expected_version then
    raise exception 'Quelqu''un a modifié cette section depuis l''ouverture de l''éditeur'
      using errcode = '40001';
  end if;

  update public.report_sections s
  set content = case when new_content is null then null else p_content end,
      status = case
        when s.status = 'not_started' and new_content is not null then 'in_progress'::public.section_status
        else s.status
      end
  where s.id = section.id
  returning s.* into saved;

  -- The version of the text moved only if the text changed.
  if saved.content_updated_at is distinct from section.content_updated_at then
    perform private.keep_section_version(saved, p_source);
  end if;
  return saved.content_updated_at;
end;
$$;

revoke all on function private.keep_section_version(public.report_sections, text)
  from public, anon, authenticated;
revoke all on function private.write_section_content(uuid, text, timestamptz, text)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Saving, accepting a draft, restoring
-- -----------------------------------------------------------------------------
-- Same signature, rights and errors as before (KRB-18), and a version.
create or replace function public.save_section_content(
  p_section_id       uuid,
  p_content          text,
  p_expected_version timestamptz
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.write_section_content(p_section_id, p_content, p_expected_version, 'save');
end;
$$;

revoke all on function public.save_section_content(uuid, text, timestamptz) from public, anon;
grant execute on function public.save_section_content(uuid, text, timestamptz) to authenticated;

-- The same as 20261014100000_master_report.sql, and a version for the
-- person who accepts the draft.
create or replace function public.accept_ai_generation(
  p_generation_id      uuid,
  p_content            text,
  p_edit_distance      integer,
  p_section_updated_at timestamptz
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  proposal public.ai_generations;
  section  public.report_sections;
  saved    public.report_sections;
begin
  proposal := private.lock_proposal(p_generation_id);

  if p_content is null or char_length(btrim(p_content)) = 0 or char_length(p_content) > 100000 then
    raise exception 'Le texte accepté doit compter entre 1 et 100 000 caractères' using errcode = '22023';
  end if;
  if p_edit_distance is null or p_edit_distance < 0 then
    raise exception 'Distance d''édition invalide' using errcode = '22023';
  end if;

  select * into section from public.report_sections s where s.id = proposal.section_id for update;
  if p_section_updated_at is not null
     and p_section_updated_at is distinct from section.content_updated_at
     and p_section_updated_at is distinct from section.updated_at then
    raise exception 'La section a changé depuis le chargement de la page' using errcode = '40001';
  end if;

  update public.report_sections s
  set content = p_content,
      status = case when s.status = 'not_started' then 'in_progress'::public.section_status else s.status end,
      ai_draft = proposal.output,
      ai_generated_at = proposal.completed_at
  where s.id = proposal.section_id
  returning s.* into saved;

  if saved.content_updated_at is distinct from section.content_updated_at then
    perform private.keep_section_version(saved, 'ai_accept');
  end if;

  update public.ai_generations g
  set accepted = true, decided_at = now(), edit_distance = p_edit_distance
  where g.id = proposal.id;

  return saved.content_updated_at;
end;
$$;

revoke all on function public.accept_ai_generation(uuid, text, integer, timestamptz) from public, anon;
grant execute on function public.accept_ai_generation(uuid, text, integer, timestamptz) to authenticated;

-- Puts the text of p_version_id back in its section, as a new 'restore'
-- version, if the section's text version is still p_expected_version.
-- Restoring an empty version clears the section, like an empty save.
-- Returns the new text version.
create or replace function public.restore_section_version(
  p_version_id       uuid,
  p_expected_version timestamptz
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept public.report_section_versions;
begin
  select * into kept from public.report_section_versions v where v.id = p_version_id;
  -- Another workspace gets the same answer as for a version that does not exist.
  if not found or not private.is_workspace_member(kept.workspace_id) then
    raise exception 'Version introuvable' using errcode = 'P0002';
  end if;
  return private.write_section_content(kept.section_id, coalesce(kept.content, ''), p_expected_version, 'restore');
end;
$$;

revoke all on function public.restore_section_version(uuid, timestamptz) from public, anon;
grant execute on function public.restore_section_version(uuid, timestamptz) to authenticated;

-- -----------------------------------------------------------------------------
-- First version of the sections that have text
-- -----------------------------------------------------------------------------
insert into public.report_section_versions (workspace_id, report_id, section_id, content, saved_by, saved_at, source)
select s.workspace_id, s.report_id, s.id, s.content, null, s.content_updated_at, 'save'
from public.report_sections s
where s.content is not null;
