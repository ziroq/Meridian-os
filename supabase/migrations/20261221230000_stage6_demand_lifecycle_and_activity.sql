-- Stage 6: enable the complete demand lifecycle and immutable interaction history.
-- Workspace members can read; owner/admin/member can capture, qualify, assign and schedule.
-- Contact history is append-only and never sends an external message.

begin;

-- Validate attribution detail and immutable interaction text bounds.
do $constraints$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_source_detail_length_check') then
    alter table public.leads add constraint leads_source_detail_length_check
      check (source_detail is null or char_length(source_detail) <= 240) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.communications'::regclass and conname = 'communications_subject_length_check') then
    alter table public.communications add constraint communications_subject_length_check
      check (subject is null or char_length(subject) <= 240) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.communications'::regclass and conname = 'communications_body_length_check') then
    alter table public.communications add constraint communications_body_length_check
      check (body is null or char_length(body) <= 4000) not valid;
  end if;
end;
$constraints$;
alter table public.leads validate constraint leads_source_detail_length_check;
alter table public.communications validate constraint communications_subject_length_check;
alter table public.communications validate constraint communications_body_length_check;

-- Lead capture and lifecycle writes share the same tenant and role boundary.
drop policy if exists leads_editors_insert on public.leads;
create policy leads_editors_insert on public.leads
  for insert to authenticated
  with check (
    public.is_org_editor(organization_id)
    and created_by = (select auth.uid())
    and (
      owner_user_id is null
      or exists (
        select 1 from public.organization_memberships membership
        where membership.organization_id = leads.organization_id
          and membership.user_id = leads.owner_user_id
      )
    )
  );

create policy leads_editors_update on public.leads
  for update to authenticated
  using (public.is_org_editor(organization_id))
  with check (
    public.is_org_editor(organization_id)
    and (
      owner_user_id is null
      or exists (
        select 1 from public.organization_memberships membership
        where membership.organization_id = leads.organization_id
          and membership.user_id = leads.owner_user_id
      )
    )
  );

-- Prevent reassignment of tenant or creator identity through an otherwise permitted update.
create or replace function private.prevent_lead_identity_change()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.organization_id is distinct from old.organization_id
     or new.created_by is distinct from old.created_by then
    raise exception 'Lead organisation and creator are immutable';
  end if;
  return new;
end;
$function$;

drop trigger if exists protect_lead_identity on public.leads;
create trigger protect_lead_identity
before update on public.leads
for each row execute function private.prevent_lead_identity_change();

-- Contact history is append-only. Workspace members may read; editors may append.
drop policy if exists communications_members_insert on public.communications;
drop policy if exists communications_members_update on public.communications;
drop policy if exists communications_members_delete on public.communications;

create policy communications_editors_insert on public.communications
  for insert to authenticated
  with check (
    public.is_org_editor(organization_id)
    and created_by = (select auth.uid())
  );

-- Existing communications_members_select policy remains the read boundary.
-- No UPDATE or DELETE policy is created: history records remain immutable.

commit;
