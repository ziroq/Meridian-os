-- Recovered from supabase_migrations.schema_migrations (applied SQL, not reconstructed).
-- Version 20261218062058, name meridian_platform_foundation_stages_1_to_5.

create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  legal_name text,
  website_url text,
  industry text,
  country_code char(2),
  default_currency char(3) not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'UTC',
  locale text not null default 'en',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, created_by)
);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','member','viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (organization_id, id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_type text not null default 'company' check (customer_type in ('person','company')),
  name text not null check (char_length(trim(name)) between 1 and 200),
  email text,
  phone text,
  website_url text,
  country_code char(2),
  external_reference text,
  lifecycle_status text not null default 'active' check (lifecycle_status in ('lead','active','inactive','former')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, external_reference)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  full_name text not null,
  email text,
  phone text,
  source text,
  source_detail text,
  status text not null default 'new' check (status in ('new','contacted','qualified','disqualified','converted')),
  owner_user_id uuid references auth.users(id) on delete set null,
  next_follow_up_at timestamptz,
  converted_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  lead_id uuid,
  title text not null,
  stage text not null default 'qualification' check (stage in ('qualification','discovery','proposal','negotiation','won','lost')),
  amount numeric(18,2) check (amount is null or amount >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  expected_close_at date,
  owner_user_id uuid references auth.users(id) on delete set null,
  lost_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, lead_id) references public.leads(organization_id, id) on delete set null
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  opportunity_id uuid,
  name text not null,
  status text not null default 'planned' check (status in ('planned','active','on_hold','completed','cancelled')),
  starts_on date,
  due_on date,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, opportunity_id) references public.opportunities(organization_id, id) on delete set null,
  check (due_on is null or starts_on is null or due_on >= starts_on)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid,
  customer_id uuid,
  title text not null,
  description text,
  status text not null default 'open' check (status in ('open','in_progress','blocked','completed','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assignee_user_id uuid references auth.users(id) on delete set null,
  due_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, project_id) references public.projects(organization_id, id) on delete set null,
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  project_id uuid,
  invoice_number text not null,
  status text not null default 'draft' check (status in ('draft','issued','partially_paid','paid','overdue','void','disputed')),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  issue_date date,
  due_date date,
  subtotal numeric(18,2) not null default 0 check (subtotal >= 0),
  tax_amount numeric(18,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(18,2) not null default 0 check (total_amount >= 0),
  amount_paid numeric(18,2) not null default 0 check (amount_paid >= 0),
  external_reference text,
  source text not null default 'manual' check (source in ('manual','csv_import','integration')),
  disputed_reason text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, invoice_number),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id),
  foreign key (organization_id, project_id) references public.projects(organization_id, id) on delete set null,
  check (amount_paid <= total_amount),
  check (due_date is null or issue_date is null or due_date >= issue_date)
);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null,
  description text not null,
  quantity numeric(14,3) not null default 1 check (quantity > 0),
  unit_amount numeric(18,2) not null default 0 check (unit_amount >= 0),
  line_total numeric(18,2) generated always as (round(quantity * unit_amount, 2)) stored,
  created_at timestamptz not null default now(),
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete cascade
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'recorded' check (status in ('pending','recorded','failed','refunded')),
  payment_date date,
  payment_method text,
  provider text,
  provider_reference text,
  verified_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id)
);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_id uuid not null,
  invoice_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (organization_id, payment_id) references public.payments(organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete cascade,
  unique (organization_id, payment_id, invoice_id)
);

create table public.business_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  event_type text not null,
  schema_version integer not null default 1 check (schema_version > 0),
  entity_type text,
  entity_id uuid,
  actor_user_id uuid references auth.users(id) on delete set null,
  occurred_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, idempotency_key)
);

create table public.workflow_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  trigger_type text not null,
  definition jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default false,
  version integer not null default 1 check (version > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_id uuid,
  trigger_event_id uuid,
  status text not null default 'queued' check (status in ('queued','running','waiting_approval','succeeded','failed','cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  available_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_error text,
  input_snapshot jsonb not null default '{}'::jsonb,
  output_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, workflow_id) references public.workflow_definitions(organization_id, id) on delete set null,
  foreign key (organization_id, trigger_event_id) references public.business_events(organization_id, id) on delete set null
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_run_id uuid,
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  action_type text not null,
  action_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired','cancelled')),
  reason text,
  expires_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, workflow_run_id) references public.workflow_runs(organization_id, id) on delete set null
);

create table public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null,
  display_name text not null,
  status text not null default 'not_connected' check (status in ('not_connected','pending','connected','error','revoked')),
  scopes text[] not null default '{}',
  external_account_id text,
  connected_by uuid references auth.users(id) on delete set null,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, provider, external_account_id)
);

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  source_name text not null,
  entity_type text not null,
  status text not null default 'pending' check (status in ('pending','validating','ready','processing','completed','failed','cancelled')),
  rows_total integer not null default 0 check (rows_total >= 0),
  rows_valid integer not null default 0 check (rows_valid >= 0),
  rows_rejected integer not null default 0 check (rows_rejected >= 0),
  error_report jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  check (rows_valid + rows_rejected <= rows_total)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  request_id text,
  created_at timestamptz not null default now()
);

create or replace function public.is_org_member(p_organization_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = (select auth.uid())
  );
$$;

grant execute on function public.is_org_member(uuid) to authenticated;

create index organization_memberships_user_idx on public.organization_memberships(user_id, organization_id);
create index customers_org_name_idx on public.customers(organization_id, name);
create index leads_org_status_followup_idx on public.leads(organization_id, status, next_follow_up_at);
create index opportunities_org_stage_idx on public.opportunities(organization_id, stage, expected_close_at);
create index projects_org_status_due_idx on public.projects(organization_id, status, due_on);
create index tasks_org_status_due_idx on public.tasks(organization_id, status, due_at);
create index invoices_org_status_due_idx on public.invoices(organization_id, status, due_date);
create index payments_org_customer_date_idx on public.payments(organization_id, customer_id, payment_date);
create index events_org_time_idx on public.business_events(organization_id, occurred_at desc);
create index events_org_entity_idx on public.business_events(organization_id, entity_type, entity_id);
create index workflow_runs_queue_idx on public.workflow_runs(status, available_at) where status in ('queued','failed');
create index audit_logs_org_time_idx on public.audit_logs(organization_id, created_at desc);

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;

create policy "members read their organizations" on public.organizations
for select to authenticated using (public.is_org_member(id));
create policy "authenticated users create their own organizations" on public.organizations
for insert to authenticated with check (created_by = (select auth.uid()));
create policy "owners and admins update organizations" on public.organizations
for update to authenticated using (
  exists (select 1 from public.organization_memberships m where m.organization_id = id and m.user_id = (select auth.uid()) and m.role in ('owner','admin'))
) with check (
  exists (select 1 from public.organization_memberships m where m.organization_id = id and m.user_id = (select auth.uid()) and m.role in ('owner','admin'))
);
create policy "members read own membership rows" on public.organization_memberships
for select to authenticated using (user_id = (select auth.uid()));
create policy "creator establishes owner membership" on public.organization_memberships
for insert to authenticated with check (
  user_id = (select auth.uid())
  and role = 'owner'
  and exists (select 1 from public.organizations o where o.id = organization_id and o.created_by = (select auth.uid()))
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'customers','leads','opportunities','projects','tasks','invoices','invoice_items',
    'payments','payment_allocations','business_events','workflow_definitions',
    'workflow_runs','approvals','integration_connections','import_jobs','audit_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))', table_name || '_members_select', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_org_member(organization_id))', table_name || '_members_insert', table_name);
    if table_name not in ('business_events','audit_logs') then
      execute format('create policy %I on public.%I for update to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id))', table_name || '_members_update', table_name);
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_org_member(organization_id))', table_name || '_members_delete', table_name);
    end if;
  end loop;
end $$;

revoke all on all tables in schema public from anon;
grant select, insert, update on public.organizations to authenticated;
grant select, insert on public.organization_memberships to authenticated;
grant select, insert, update, delete on
  public.customers, public.leads, public.opportunities, public.projects, public.tasks,
  public.invoices, public.invoice_items, public.payments, public.payment_allocations,
  public.workflow_definitions, public.workflow_runs, public.approvals,
  public.integration_connections, public.import_jobs
to authenticated;
grant select, insert on public.business_events, public.audit_logs to authenticated;
