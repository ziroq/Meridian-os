create extension if not exists pgcrypto;
create role authenticated nologin;
create role anon nologin;
create schema auth;
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create table public.organizations (id uuid primary key);
create table public.organization_memberships (
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null,
  role text not null check (role in ('owner','admin','member','viewer')),
  primary key (organization_id,user_id)
);
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  capture_request_id uuid,
  full_name text not null,
  email text,
  phone text,
  source text,
  status text not null default 'new' check (status in ('new','contacted','qualified','disqualified','converted')),
  notes text,
  owner_user_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
create or replace function public.is_org_member(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid())
  );
$$;

alter table public.leads enable row level security;
create policy leads_members_select on public.leads
  for select to authenticated using (public.is_org_member(organization_id));

grant usage on schema public, auth to authenticated;
grant execute on function auth.uid() to authenticated;
grant select, insert, update, delete on public.leads to authenticated;
grant select on public.organization_memberships to authenticated;
