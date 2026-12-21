-- Stage 6.1: harden lead input constraints and role-based write access.
-- Existing lead reads remain available to every organisation member, including viewers.
-- Lead creation/update/deletion is restricted to owner, admin and member roles.

begin;

alter table public.leads add column if not exists capture_request_id uuid;
create unique index if not exists leads_organization_capture_request_unique
  on public.leads (organization_id, capture_request_id);

create or replace function public.is_org_editor(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.organization_memberships as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = (select auth.uid())
      and membership.role in ('owner', 'admin', 'member')
  );
$function$;

revoke all on function public.is_org_editor(uuid) from public, anon;
grant execute on function public.is_org_editor(uuid) to authenticated;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_full_name_length_check') then
    alter table public.leads add constraint leads_full_name_length_check
      check (char_length(btrim(full_name)) between 2 and 160) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_email_format_check') then
    alter table public.leads add constraint leads_email_format_check
      check (email is null or (char_length(email) <= 254 and email = btrim(email) and email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_phone_length_check') then
    alter table public.leads add constraint leads_phone_length_check
      check (phone is null or (char_length(phone) <= 40 and phone = btrim(phone))) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_source_length_check') then
    alter table public.leads add constraint leads_source_length_check
      check (source is null or char_length(source) <= 80) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and conname = 'leads_notes_length_check') then
    alter table public.leads add constraint leads_notes_length_check
      check (notes is null or char_length(notes) <= 4000) not valid;
  end if;
end;
$constraints$;

alter table public.leads validate constraint leads_full_name_length_check;
alter table public.leads validate constraint leads_email_format_check;
alter table public.leads validate constraint leads_phone_length_check;
alter table public.leads validate constraint leads_source_length_check;
alter table public.leads validate constraint leads_notes_length_check;

drop policy if exists leads_members_insert on public.leads;
drop policy if exists leads_members_update on public.leads;
drop policy if exists leads_members_delete on public.leads;

create policy leads_editors_insert on public.leads
  for insert to authenticated
  with check (
    public.is_org_editor(organization_id)
    and created_by = (select auth.uid())
    and (owner_user_id is null or owner_user_id = (select auth.uid()))
  );

create policy leads_editors_update on public.leads
  for update to authenticated
  using (public.is_org_editor(organization_id))
  with check (public.is_org_editor(organization_id));

create policy leads_editors_delete on public.leads
  for delete to authenticated
  using (public.is_org_editor(organization_id));

commit;
