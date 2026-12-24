-- Applied to live project csprkdsiqbgvcuuiezsb (intake_form_endpoint).
-- Secret key cards for website and channel intake. Only a SHA-256 hash of each key is stored.

create table public.intake_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.intake_keys enable row level security;
create policy intake_keys_admins_select on public.intake_keys
  for select to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']));
revoke all on public.intake_keys from anon, authenticated;
grant select on public.intake_keys to authenticated;

create or replace function public.create_intake_key(p_organization_id uuid, p_label text)
returns text
language plpgsql security definer set search_path to ''
as $$
declare
  v_key text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not private.has_org_role(p_organization_id, array['owner','admin']) then
    raise exception 'Only owners and admins can create intake keys' using errcode = '42501';
  end if;
  if p_label is null or char_length(btrim(p_label)) not between 1 and 80 then
    raise exception 'Label must be 1 to 80 characters' using errcode = '22023';
  end if;
  v_key := 'mk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.intake_keys (organization_id, label, key_prefix, key_hash, created_by)
  values (p_organization_id, btrim(p_label), left(v_key, 10), encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), (select auth.uid()));
  return v_key;
end;
$$;

revoke all on function public.create_intake_key(uuid, text) from public, anon;
grant execute on function public.create_intake_key(uuid, text) to authenticated;
