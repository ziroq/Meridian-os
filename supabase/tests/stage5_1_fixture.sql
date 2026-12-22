-- Disposable PostgreSQL fixture for Stage 5.1 migration tests.
-- This schema is synthetic and must never be pointed at Meridian production.

create extension if not exists pgcrypto;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin;

create schema auth;
create table auth.users (id uuid primary key);
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table public.organizations (
  id uuid primary key
);

create or replace function public.is_org_member(p_organization_id uuid)
returns boolean
language sql stable
as $$
  select current_setting('app.org_id', true) = p_organization_id::text
$$;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  full_name text not null,
  email text,
  source text,
  status text not null default 'new',
  owner_user_id uuid references auth.users(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.leads enable row level security;
create policy leads_members_insert on public.leads
  for insert to authenticated
  with check (public.is_org_member(organization_id));
grant insert, select on public.leads to authenticated;

create table public.business_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  event_type text not null,
  schema_version integer not null default 1 check (schema_version > 0),
  entity_type text,
  entity_id uuid,
  actor_user_id uuid references auth.users(id),
  occurred_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text,
  unique (organization_id, id),
  unique (organization_id, idempotency_key)
);

create table public.workflow_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name text not null,
  trigger_type text not null,
  definition jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default true,
  version integer not null default 1 check (version > 0)
);

create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  workflow_id uuid,
  trigger_event_id uuid,
  status text not null default 'queued',
  input_snapshot jsonb not null default '{}'::jsonb
);

create table public.job_queue (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  job_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  idempotency_key text,
  unique (organization_id, idempotency_key)
);

grant all on public.business_events, public.workflow_definitions,
  public.workflow_runs, public.job_queue to authenticated;
grant all on public.business_events, public.workflow_definitions,
  public.workflow_runs, public.job_queue to service_role;
