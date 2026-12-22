-- Minimal isolated schema for real Auth + PostgREST integration tests.
-- This is intentionally not a substitute for replaying Meridian's full production schema.
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Integration Test Organization'
);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.workflow_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  trigger_type text not null check (trigger_type in ('event', 'manual')),
  definition jsonb not null,
  is_enabled boolean not null default false,
  version integer not null default 1,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_id uuid references public.workflow_definitions(id) on delete cascade,
  status text not null default 'queued',
  attempt_count integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  last_error text,
  input_snapshot jsonb not null default '{}'::jsonb,
  output_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_run_id uuid not null references public.workflow_runs(id) on delete cascade,
  action_type text not null,
  action_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  reason text,
  expires_at timestamptz,
  decided_at timestamptz,
  decision_note text,
  step_index integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.job_queue (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  job_type text not null,
  status text not null default 'queued',
  attempts integer not null default 0,
  last_error text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workflow_runs enable row level security;
alter table public.approvals enable row level security;
alter table public.job_queue enable row level security;
grant all on public.workflow_runs, public.approvals, public.job_queue to service_role;

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.workflow_definitions enable row level security;

grant usage on schema public to service_role;
grant all on public.organizations, public.organization_memberships, public.workflow_definitions to service_role;
notify pgrst, 'reload schema';
