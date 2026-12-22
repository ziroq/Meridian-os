-- MERIDIAN LIVE DATABASE FORENSIC SCHEMA SNAPSHOT
-- Source project: csprkdsiqbgvcuuiezsb; captured 2026-12-19
-- This is NOT a verified migration baseline and MUST NOT be replayed against production.
-- It is a catalog-derived reconstruction aid. Validate on an isolated clean database first.
-- Managed Supabase schemas (auth, storage, vault), bucket configuration, publication settings,
-- cron jobs, secrets, Edge Functions, grants/default ACLs outside public table grants,
-- ownership, comments and provider configuration are not fully represented here.
-- Constraints are deliberately separated from table creation to reduce FK ordering issues.
-- Function/view dependency order and extension privileges still require validation.

create schema if not exists private;

-- ============================================================
-- 01_extensions.sql
-- ============================================================
create extension if not exists "uuid-ossp" with schema extensions; -- observed version 1.1
create extension if not exists pg_cron; -- observed version 1.6.4
create extension if not exists pg_net; -- observed version 0.20.4
create extension if not exists pg_stat_statements with schema extensions; -- observed version 1.11
create extension if not exists pgcrypto with schema extensions; -- observed version 1.3
create extension if not exists supabase_vault with schema vault; -- observed version 0.3.2


-- ============================================================
-- 02_tables.sql
-- ============================================================
create table public.approvals (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  workflow_run_id uuid,
  requested_by uuid,
  decided_by uuid,
  action_type text not null,
  action_payload jsonb default '{}'::jsonb not null,
  status text default 'pending'::text not null,
  reason text,
  expires_at timestamp with time zone,
  decided_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  idempotency_key text,
  step_index integer default 0 not null,
  decision_note text
);

create table public.audit_logs (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  actor_user_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  request_id text,
  created_at timestamp with time zone default now() not null
);

create table public.business_events (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  event_type text not null,
  schema_version integer default 1 not null,
  entity_type text,
  entity_id uuid,
  actor_user_id uuid default auth.uid(),
  occurred_at timestamp with time zone default now() not null,
  payload jsonb default '{}'::jsonb not null,
  idempotency_key text,
  created_at timestamp with time zone default now() not null
);

create table public.catalog_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  item_type text default 'service'::text not null,
  name text not null,
  description text,
  sku text,
  unit_amount numeric(18,2) default 0 not null,
  currency character(3) default 'USD'::bpchar not null,
  is_active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.communications (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid,
  lead_id uuid,
  channel text not null,
  direction text not null,
  subject text,
  body text,
  occurred_at timestamp with time zone default now() not null,
  external_reference text,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.customers (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_type text default 'company'::text not null,
  name text not null,
  email text,
  phone text,
  website_url text,
  country_code character(2),
  external_reference text,
  lifecycle_status text default 'active'::text not null,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.import_jobs (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  source_name text not null,
  entity_type text not null,
  status text default 'pending'::text not null,
  rows_total integer default 0 not null,
  rows_valid integer default 0 not null,
  rows_rejected integer default 0 not null,
  error_report jsonb default '[]'::jsonb not null,
  created_by uuid,
  started_at timestamp with time zone,
  completed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

create table public.integration_connections (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  provider text not null,
  display_name text not null,
  status text default 'not_connected'::text not null,
  scopes text[] default '{}'::text[] not null,
  external_account_id text,
  connected_by uuid,
  last_synced_at timestamp with time zone,
  last_error text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.invoice_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  invoice_id uuid not null,
  description text not null,
  quantity numeric(14,3) default 1 not null,
  unit_amount numeric(18,2) default 0 not null,
  line_total numeric(18,2) generated always as (round((quantity * unit_amount), 2)) stored,
  created_at timestamp with time zone default now() not null
);

create table public.invoices (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  project_id uuid,
  invoice_number text not null,
  status text default 'draft'::text not null,
  currency character(3) default 'USD'::bpchar not null,
  issue_date date,
  due_date date,
  subtotal numeric(18,2) default 0 not null,
  tax_amount numeric(18,2) default 0 not null,
  total_amount numeric(18,2) default 0 not null,
  amount_paid numeric(18,2) default 0 not null,
  external_reference text,
  source text default 'manual'::text not null,
  disputed_reason text,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.job_queue (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  job_type text not null,
  payload jsonb default '{}'::jsonb not null,
  status text default 'queued'::text not null,
  attempts integer default 0 not null,
  max_attempts integer default 5 not null,
  run_at timestamp with time zone default now() not null,
  locked_until timestamp with time zone,
  idempotency_key text,
  last_error text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  locked_by uuid,
  result jsonb default '{}'::jsonb not null,
  completed_at timestamp with time zone,
  dead_lettered_at timestamp with time zone
);

create table public.leads (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid,
  full_name text not null,
  email text,
  phone text,
  source text,
  source_detail text,
  status text default 'new'::text not null,
  owner_user_id uuid,
  next_follow_up_at timestamp with time zone,
  converted_at timestamp with time zone,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.opportunities (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  lead_id uuid,
  title text not null,
  stage text default 'qualification'::text not null,
  amount numeric(18,2),
  currency character(3) default 'USD'::bpchar not null,
  expected_close_at date,
  owner_user_id uuid,
  lost_reason text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.organization_memberships (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  user_id uuid not null,
  role text default 'owner'::text not null,
  invited_by uuid,
  joined_at timestamp with time zone default now() not null,
  created_at timestamp with time zone default now() not null
);

create table public.organizations (
  id uuid default gen_random_uuid() not null,
  name text not null,
  slug text not null,
  legal_name text,
  website_url text,
  industry text,
  country_code character(2),
  default_currency character(3) default 'USD'::bpchar not null,
  timezone text default 'UTC'::text not null,
  locale text default 'en'::text not null,
  created_by uuid not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.payment_allocations (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  payment_id uuid not null,
  invoice_id uuid not null,
  amount numeric(18,2) not null,
  created_at timestamp with time zone default now() not null
);

create table public.payments (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  amount numeric(18,2) not null,
  currency character(3) not null,
  status text default 'recorded'::text not null,
  payment_date date,
  payment_method text,
  provider text,
  provider_reference text,
  verified_at timestamp with time zone,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.project_milestones (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  project_id uuid not null,
  name text not null,
  status text default 'pending'::text not null,
  due_at timestamp with time zone,
  completed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.projects (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  opportunity_id uuid,
  name text not null,
  status text default 'planned'::text not null,
  starts_on date,
  due_on date,
  completed_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.quote_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  quote_id uuid not null,
  catalog_item_id uuid,
  description text not null,
  quantity numeric(14,3) default 1 not null,
  unit_amount numeric(18,2) default 0 not null,
  line_total numeric(18,2) generated always as (round((quantity * unit_amount), 2)) stored,
  created_at timestamp with time zone default now() not null
);

create table public.quotes (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  opportunity_id uuid,
  quote_number text not null,
  status text default 'draft'::text not null,
  currency character(3) default 'USD'::bpchar not null,
  valid_until date,
  subtotal numeric(18,2) default 0 not null,
  tax_amount numeric(18,2) default 0 not null,
  total_amount numeric(18,2) default 0 not null,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.tasks (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  project_id uuid,
  customer_id uuid,
  title text not null,
  description text,
  status text default 'open'::text not null,
  priority text default 'normal'::text not null,
  assignee_user_id uuid,
  due_at timestamp with time zone,
  completed_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.workflow_definitions (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  description text,
  trigger_type text not null,
  definition jsonb default '{}'::jsonb not null,
  is_enabled boolean default false not null,
  version integer default 1 not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.workflow_runs (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  workflow_id uuid,
  trigger_event_id uuid,
  status text default 'queued'::text not null,
  attempt_count integer default 0 not null,
  available_at timestamp with time zone default now() not null,
  started_at timestamp with time zone,
  finished_at timestamp with time zone,
  last_error text,
  input_snapshot jsonb default '{}'::jsonb not null,
  output_snapshot jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);



-- ============================================================
-- 03_constraints.sql
-- ============================================================
alter table approvals add constraint approvals_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table approvals add constraint approvals_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table approvals add constraint approvals_organization_id_id_key UNIQUE (organization_id, id);
alter table approvals add constraint approvals_organization_id_idempotency_key_key UNIQUE (organization_id, idempotency_key);
alter table approvals add constraint approvals_organization_id_workflow_run_id_fkey FOREIGN KEY (organization_id, workflow_run_id) REFERENCES workflow_runs(organization_id, id) ON DELETE SET NULL (workflow_run_id);
alter table approvals add constraint approvals_pkey PRIMARY KEY (id);
alter table approvals add constraint approvals_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table approvals add constraint approvals_status_check CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'expired'::text, 'cancelled'::text]));
alter table audit_logs add constraint audit_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table audit_logs add constraint audit_logs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table audit_logs add constraint audit_logs_pkey PRIMARY KEY (id);
alter table business_events add constraint business_events_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table business_events add constraint business_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table business_events add constraint business_events_organization_id_id_key UNIQUE (organization_id, id);
alter table business_events add constraint business_events_organization_id_idempotency_key_key UNIQUE (organization_id, idempotency_key);
alter table business_events add constraint business_events_pkey PRIMARY KEY (id);
alter table business_events add constraint business_events_schema_version_check CHECK (schema_version > 0);
alter table catalog_items add constraint catalog_items_currency_check CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table catalog_items add constraint catalog_items_item_type_check CHECK (item_type = ANY (ARRAY['product'::text, 'service'::text]));
alter table catalog_items add constraint catalog_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table catalog_items add constraint catalog_items_organization_id_id_key UNIQUE (organization_id, id);
alter table catalog_items add constraint catalog_items_organization_id_sku_key UNIQUE (organization_id, sku);
alter table catalog_items add constraint catalog_items_pkey PRIMARY KEY (id);
alter table catalog_items add constraint catalog_items_unit_amount_check CHECK (unit_amount >= 0::numeric);
alter table communications add constraint communications_channel_check CHECK (channel = ANY (ARRAY['email'::text, 'phone'::text, 'sms'::text, 'chat'::text, 'meeting'::text, 'social'::text, 'other'::text]));
alter table communications add constraint communications_check CHECK (customer_id IS NOT NULL OR lead_id IS NOT NULL);
alter table communications add constraint communications_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table communications add constraint communications_direction_check CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text, 'internal'::text]));
alter table communications add constraint communications_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id) ON DELETE SET NULL (customer_id);
alter table communications add constraint communications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table communications add constraint communications_organization_id_lead_id_fkey FOREIGN KEY (organization_id, lead_id) REFERENCES leads(organization_id, id) ON DELETE SET NULL (lead_id);
alter table communications add constraint communications_pkey PRIMARY KEY (id);
alter table customers add constraint customers_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table customers add constraint customers_customer_type_check CHECK (customer_type = ANY (ARRAY['person'::text, 'company'::text]));
alter table customers add constraint customers_lifecycle_status_check CHECK (lifecycle_status = ANY (ARRAY['lead'::text, 'active'::text, 'inactive'::text, 'former'::text]));
alter table customers add constraint customers_name_check CHECK (char_length(TRIM(BOTH FROM name)) >= 1 AND char_length(TRIM(BOTH FROM name)) <= 200);
alter table customers add constraint customers_organization_id_external_reference_key UNIQUE (organization_id, external_reference);
alter table customers add constraint customers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table customers add constraint customers_organization_id_id_key UNIQUE (organization_id, id);
alter table customers add constraint customers_pkey PRIMARY KEY (id);
alter table import_jobs add constraint import_jobs_check CHECK ((rows_valid + rows_rejected) <= rows_total);
alter table import_jobs add constraint import_jobs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table import_jobs add constraint import_jobs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table import_jobs add constraint import_jobs_organization_id_id_key UNIQUE (organization_id, id);
alter table import_jobs add constraint import_jobs_pkey PRIMARY KEY (id);
alter table import_jobs add constraint import_jobs_rows_rejected_check CHECK (rows_rejected >= 0);
alter table import_jobs add constraint import_jobs_rows_total_check CHECK (rows_total >= 0);
alter table import_jobs add constraint import_jobs_rows_valid_check CHECK (rows_valid >= 0);
alter table import_jobs add constraint import_jobs_status_check CHECK (status = ANY (ARRAY['pending'::text, 'validating'::text, 'ready'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]));
alter table integration_connections add constraint integration_connections_connected_by_fkey FOREIGN KEY (connected_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table integration_connections add constraint integration_connections_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table integration_connections add constraint integration_connections_organization_id_id_key UNIQUE (organization_id, id);
alter table integration_connections add constraint integration_connections_organization_id_provider_external_a_key UNIQUE (organization_id, provider, external_account_id);
alter table integration_connections add constraint integration_connections_pkey PRIMARY KEY (id);
alter table integration_connections add constraint integration_connections_status_check CHECK (status = ANY (ARRAY['not_connected'::text, 'pending'::text, 'connected'::text, 'error'::text, 'revoked'::text]));
alter table invoice_items add constraint invoice_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table invoice_items add constraint invoice_items_organization_id_invoice_id_fkey FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices(organization_id, id) ON DELETE CASCADE;
alter table invoice_items add constraint invoice_items_pkey PRIMARY KEY (id);
alter table invoice_items add constraint invoice_items_quantity_check CHECK (quantity > 0::numeric);
alter table invoice_items add constraint invoice_items_unit_amount_check CHECK (unit_amount >= 0::numeric);
alter table invoices add constraint invoices_amount_paid_check CHECK (amount_paid >= 0::numeric);
alter table invoices add constraint invoices_check CHECK (amount_paid <= total_amount);
alter table invoices add constraint invoices_check1 CHECK (due_date IS NULL OR issue_date IS NULL OR due_date >= issue_date);
alter table invoices add constraint invoices_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table invoices add constraint invoices_currency_check CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table invoices add constraint invoices_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id);
alter table invoices add constraint invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table invoices add constraint invoices_organization_id_id_key UNIQUE (organization_id, id);
alter table invoices add constraint invoices_organization_id_invoice_number_key UNIQUE (organization_id, invoice_number);
alter table invoices add constraint invoices_organization_id_project_id_fkey FOREIGN KEY (organization_id, project_id) REFERENCES projects(organization_id, id) ON DELETE SET NULL (project_id);
alter table invoices add constraint invoices_pkey PRIMARY KEY (id);
alter table invoices add constraint invoices_source_check CHECK (source = ANY (ARRAY['manual'::text, 'csv_import'::text, 'integration'::text]));
alter table invoices add constraint invoices_status_check CHECK (status = ANY (ARRAY['draft'::text, 'issued'::text, 'partially_paid'::text, 'paid'::text, 'overdue'::text, 'void'::text, 'disputed'::text]));
alter table invoices add constraint invoices_subtotal_check CHECK (subtotal >= 0::numeric);
alter table invoices add constraint invoices_tax_amount_check CHECK (tax_amount >= 0::numeric);
alter table invoices add constraint invoices_total_amount_check CHECK (total_amount >= 0::numeric);
alter table job_queue add constraint job_queue_attempts_check CHECK (attempts >= 0);
alter table job_queue add constraint job_queue_max_attempts_check CHECK (max_attempts >= 1 AND max_attempts <= 20);
alter table job_queue add constraint job_queue_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table job_queue add constraint job_queue_organization_id_idempotency_key_key UNIQUE (organization_id, idempotency_key);
alter table job_queue add constraint job_queue_pkey PRIMARY KEY (id);
alter table job_queue add constraint job_queue_status_check CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text]));
alter table leads add constraint leads_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table leads add constraint leads_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id) ON DELETE SET NULL (customer_id);
alter table leads add constraint leads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table leads add constraint leads_organization_id_id_key UNIQUE (organization_id, id);
alter table leads add constraint leads_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table leads add constraint leads_pkey PRIMARY KEY (id);
alter table leads add constraint leads_status_check CHECK (status = ANY (ARRAY['new'::text, 'contacted'::text, 'qualified'::text, 'disqualified'::text, 'converted'::text]));
alter table opportunities add constraint opportunities_amount_check CHECK (amount IS NULL OR amount >= 0::numeric);
alter table opportunities add constraint opportunities_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table opportunities add constraint opportunities_currency_check CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table opportunities add constraint opportunities_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id);
alter table opportunities add constraint opportunities_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table opportunities add constraint opportunities_organization_id_id_key UNIQUE (organization_id, id);
alter table opportunities add constraint opportunities_organization_id_lead_id_fkey FOREIGN KEY (organization_id, lead_id) REFERENCES leads(organization_id, id) ON DELETE SET NULL (lead_id);
alter table opportunities add constraint opportunities_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table opportunities add constraint opportunities_pkey PRIMARY KEY (id);
alter table opportunities add constraint opportunities_stage_check CHECK (stage = ANY (ARRAY['qualification'::text, 'discovery'::text, 'proposal'::text, 'negotiation'::text, 'won'::text, 'lost'::text]));
alter table organization_memberships add constraint organization_memberships_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table organization_memberships add constraint organization_memberships_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table organization_memberships add constraint organization_memberships_organization_id_id_key UNIQUE (organization_id, id);
alter table organization_memberships add constraint organization_memberships_organization_id_user_id_key UNIQUE (organization_id, user_id);
alter table organization_memberships add constraint organization_memberships_pkey PRIMARY KEY (id);
alter table organization_memberships add constraint organization_memberships_role_check CHECK (role = ANY (ARRAY['owner'::text, 'admin'::text, 'member'::text, 'viewer'::text]));
alter table organization_memberships add constraint organization_memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table organizations add constraint organizations_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table organizations add constraint organizations_default_currency_check CHECK (default_currency ~ '^[A-Z]{3}$'::text);
alter table organizations add constraint organizations_id_created_by_key UNIQUE (id, created_by);
alter table organizations add constraint organizations_name_check CHECK (char_length(TRIM(BOTH FROM name)) >= 2 AND char_length(TRIM(BOTH FROM name)) <= 120);
alter table organizations add constraint organizations_pkey PRIMARY KEY (id);
alter table organizations add constraint organizations_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text);
alter table organizations add constraint organizations_slug_key UNIQUE (slug);
alter table payment_allocations add constraint payment_allocations_amount_check CHECK (amount > 0::numeric);
alter table payment_allocations add constraint payment_allocations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table payment_allocations add constraint payment_allocations_organization_id_invoice_id_fkey FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices(organization_id, id) ON DELETE CASCADE;
alter table payment_allocations add constraint payment_allocations_organization_id_payment_id_fkey FOREIGN KEY (organization_id, payment_id) REFERENCES payments(organization_id, id) ON DELETE CASCADE;
alter table payment_allocations add constraint payment_allocations_organization_id_payment_id_invoice_id_key UNIQUE (organization_id, payment_id, invoice_id);
alter table payment_allocations add constraint payment_allocations_pkey PRIMARY KEY (id);
alter table payments add constraint payments_amount_check CHECK (amount > 0::numeric);
alter table payments add constraint payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table payments add constraint payments_currency_check CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table payments add constraint payments_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id);
alter table payments add constraint payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table payments add constraint payments_organization_id_id_key UNIQUE (organization_id, id);
alter table payments add constraint payments_pkey PRIMARY KEY (id);
alter table payments add constraint payments_status_check CHECK (status = ANY (ARRAY['pending'::text, 'recorded'::text, 'failed'::text, 'refunded'::text]));
alter table project_milestones add constraint project_milestones_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table project_milestones add constraint project_milestones_organization_id_project_id_fkey FOREIGN KEY (organization_id, project_id) REFERENCES projects(organization_id, id) ON DELETE CASCADE;
alter table project_milestones add constraint project_milestones_pkey PRIMARY KEY (id);
alter table project_milestones add constraint project_milestones_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'blocked'::text, 'completed'::text]));
alter table projects add constraint projects_check CHECK (due_on IS NULL OR starts_on IS NULL OR due_on >= starts_on);
alter table projects add constraint projects_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table projects add constraint projects_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id);
alter table projects add constraint projects_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table projects add constraint projects_organization_id_id_key UNIQUE (organization_id, id);
alter table projects add constraint projects_organization_id_opportunity_id_fkey FOREIGN KEY (organization_id, opportunity_id) REFERENCES opportunities(organization_id, id) ON DELETE SET NULL (opportunity_id);
alter table projects add constraint projects_pkey PRIMARY KEY (id);
alter table projects add constraint projects_status_check CHECK (status = ANY (ARRAY['planned'::text, 'active'::text, 'on_hold'::text, 'completed'::text, 'cancelled'::text]));
alter table quote_items add constraint quote_items_organization_id_catalog_item_id_fkey FOREIGN KEY (organization_id, catalog_item_id) REFERENCES catalog_items(organization_id, id) ON DELETE SET NULL (catalog_item_id);
alter table quote_items add constraint quote_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table quote_items add constraint quote_items_organization_id_quote_id_fkey FOREIGN KEY (organization_id, quote_id) REFERENCES quotes(organization_id, id) ON DELETE CASCADE;
alter table quote_items add constraint quote_items_pkey PRIMARY KEY (id);
alter table quote_items add constraint quote_items_quantity_check CHECK (quantity > 0::numeric);
alter table quote_items add constraint quote_items_unit_amount_check CHECK (unit_amount >= 0::numeric);
alter table quotes add constraint quotes_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table quotes add constraint quotes_currency_check CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table quotes add constraint quotes_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id);
alter table quotes add constraint quotes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table quotes add constraint quotes_organization_id_id_key UNIQUE (organization_id, id);
alter table quotes add constraint quotes_organization_id_opportunity_id_fkey FOREIGN KEY (organization_id, opportunity_id) REFERENCES opportunities(organization_id, id) ON DELETE SET NULL (opportunity_id);
alter table quotes add constraint quotes_organization_id_quote_number_key UNIQUE (organization_id, quote_number);
alter table quotes add constraint quotes_pkey PRIMARY KEY (id);
alter table quotes add constraint quotes_status_check CHECK (status = ANY (ARRAY['draft'::text, 'sent'::text, 'accepted'::text, 'rejected'::text, 'expired'::text, 'cancelled'::text]));
alter table quotes add constraint quotes_subtotal_check CHECK (subtotal >= 0::numeric);
alter table quotes add constraint quotes_tax_amount_check CHECK (tax_amount >= 0::numeric);
alter table quotes add constraint quotes_total_amount_check CHECK (total_amount >= 0::numeric);
alter table tasks add constraint tasks_assignee_user_id_fkey FOREIGN KEY (assignee_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table tasks add constraint tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table tasks add constraint tasks_organization_id_customer_id_fkey FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id) ON DELETE SET NULL (customer_id);
alter table tasks add constraint tasks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table tasks add constraint tasks_organization_id_id_key UNIQUE (organization_id, id);
alter table tasks add constraint tasks_organization_id_project_id_fkey FOREIGN KEY (organization_id, project_id) REFERENCES projects(organization_id, id) ON DELETE SET NULL (project_id);
alter table tasks add constraint tasks_pkey PRIMARY KEY (id);
alter table tasks add constraint tasks_priority_check CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text]));
alter table tasks add constraint tasks_status_check CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'blocked'::text, 'completed'::text, 'cancelled'::text]));
alter table workflow_definitions add constraint workflow_definitions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table workflow_definitions add constraint workflow_definitions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table workflow_definitions add constraint workflow_definitions_organization_id_id_key UNIQUE (organization_id, id);
alter table workflow_definitions add constraint workflow_definitions_pkey PRIMARY KEY (id);
alter table workflow_definitions add constraint workflow_definitions_version_check CHECK (version > 0);
alter table workflow_runs add constraint workflow_runs_attempt_count_check CHECK (attempt_count >= 0);
alter table workflow_runs add constraint workflow_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table workflow_runs add constraint workflow_runs_organization_id_id_key UNIQUE (organization_id, id);
alter table workflow_runs add constraint workflow_runs_organization_id_trigger_event_id_fkey FOREIGN KEY (organization_id, trigger_event_id) REFERENCES business_events(organization_id, id) ON DELETE SET NULL (trigger_event_id);
alter table workflow_runs add constraint workflow_runs_organization_id_workflow_id_fkey FOREIGN KEY (organization_id, workflow_id) REFERENCES workflow_definitions(organization_id, id) ON DELETE SET NULL (workflow_id);
alter table workflow_runs add constraint workflow_runs_pkey PRIMARY KEY (id);
alter table workflow_runs add constraint workflow_runs_status_check CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'waiting_approval'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text]));


-- ============================================================
-- 04_functions.sql
-- ============================================================
CREATE OR REPLACE FUNCTION private.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.write_audit_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_org uuid;
  v_actor uuid;
  v_entity uuid;
  v_before jsonb;
  v_after jsonb;
  v_record jsonb;
begin
  if tg_op = 'DELETE' then
    v_record := to_jsonb(old);
    v_before := v_record;
  elsif tg_op = 'UPDATE' then
    v_record := to_jsonb(new);
    v_before := to_jsonb(old);
    v_after := v_record;
  else
    v_record := to_jsonb(new);
    v_after := v_record;
  end if;

  v_org := nullif(v_record ->> 'organization_id', '')::uuid;

  if v_org is null and tg_table_name = 'organizations' then
    v_org := nullif(v_record ->> 'id', '')::uuid;
  end if;

  v_entity := nullif(v_record ->> 'id', '')::uuid;
  v_actor := auth.uid();

  if v_org is null then
    raise exception 'Audit log cannot resolve organization scope for table %', tg_table_name;
  end if;

  insert into public.audit_logs(
    organization_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    before_state,
    after_state
  )
  values (
    v_org,
    v_actor,
    lower(tg_op),
    tg_table_name,
    v_entity,
    v_before,
    v_after
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.claim_jobs(p_worker_id uuid, p_limit integer DEFAULT 10, p_lease_seconds integer DEFAULT 180)
 RETURNS SETOF job_queue
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 25);
  v_lease_seconds integer := least(greatest(coalesce(p_lease_seconds, 180), 15), 900);
BEGIN
  IF p_worker_id IS NULL THEN
    RAISE EXCEPTION 'Worker ID is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.job_queue
  SET
    status = 'failed',
    locked_until = NULL,
    locked_by = NULL,
    last_error = coalesce(last_error, 'Worker lease expired after maximum attempts'),
    dead_lettered_at = now(),
    updated_at = now()
  WHERE status = 'running'
    AND locked_until <= now()
    AND attempts >= max_attempts;

  RETURN QUERY
  WITH candidates AS (
    SELECT id
    FROM public.job_queue
    WHERE
      (status = 'queued' AND run_at <= now())
      OR (status = 'running' AND locked_until <= now() AND attempts < max_attempts)
    ORDER BY run_at ASC, created_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.job_queue AS q
  SET
    status = 'running',
    attempts = q.attempts + 1,
    locked_until = now() + pg_catalog.make_interval(secs => v_lease_seconds),
    locked_by = p_worker_id,
    updated_at = now()
  FROM candidates
  WHERE q.id = candidates.id
  RETURNING q.*;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.complete_job(p_job_id uuid, p_worker_id uuid, p_result jsonb DEFAULT '{}'::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.job_queue
  SET
    status = 'succeeded',
    result = coalesce(p_result, '{}'::jsonb),
    completed_at = now(),
    last_error = NULL,
    locked_until = NULL,
    locked_by = NULL,
    updated_at = now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > now();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.create_workspace(p_name text, p_slug text)
 RETURNS organizations
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_org public.organizations;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to create a workspace'
      using errcode = '42501';
  end if;

  if p_name is null or char_length(btrim(p_name)) < 2 or char_length(btrim(p_name)) > 120 then
    raise exception 'Workspace name must contain between 2 and 120 characters'
      using errcode = '22023';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 64 then
    raise exception 'Workspace slug is invalid'
      using errcode = '22023';
  end if;

  insert into public.organizations(name, slug, created_by)
  values (btrim(p_name), p_slug, v_user_id)
  returning * into v_org;

  insert into public.organization_memberships(organization_id, user_id, role)
  values (v_org.id, v_user_id, 'owner');

  return v_org;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.decide_approval(p_approval_id uuid, p_decision text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
  v_workflow_run_id uuid;
  v_status text;
  v_step_index integer;
  v_expires_at timestamptz;
  v_role text;
  v_updated integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '28000';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id, workflow_run_id, status, step_index, expires_at
  INTO v_organization_id, v_workflow_run_id, v_status, v_step_index, v_expires_at
  FROM public.approvals
  WHERE id = p_approval_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approval not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT role INTO v_role
  FROM public.organization_memberships
  WHERE organization_id = v_organization_id
    AND user_id = v_user_id;

  IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only workspace owners and admins can decide approvals' USING ERRCODE = '42501';
  END IF;

  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'Approval is no longer pending' USING ERRCODE = '55000';
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    UPDATE public.approvals
    SET status = 'expired',
        decided_by = v_user_id,
        decided_at = now(),
        decision_note = pg_catalog.left(p_reason, 2000)
    WHERE id = p_approval_id;

    IF v_workflow_run_id IS NOT NULL THEN
      UPDATE public.workflow_runs
      SET status = 'failed',
          last_error = 'Approval expired',
          finished_at = now(),
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object('last_approval_id', p_approval_id, 'last_approval_status', 'expired'),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';
    END IF;

    RETURN jsonb_build_object('approval_id', p_approval_id, 'status', 'expired');
  END IF;

  UPDATE public.approvals
  SET status = p_decision,
      decided_by = v_user_id,
      decided_at = now(),
      decision_note = pg_catalog.left(p_reason, 2000)
  WHERE id = p_approval_id;

  IF v_workflow_run_id IS NOT NULL THEN
    IF p_decision = 'approved' THEN
      UPDATE public.workflow_runs
      SET status = 'queued',
          last_error = NULL,
          finished_at = NULL,
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object(
              'pending_approval_id', NULL,
              'resume_from_step_index', v_step_index + 1,
              'last_approval_id', p_approval_id,
              'last_approval_status', 'approved'
            ),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';

      GET DIAGNOSTICS v_updated = ROW_COUNT;
      IF v_updated <> 1 THEN
        RAISE EXCEPTION 'Workflow run is not waiting for this approval' USING ERRCODE = '55000';
      END IF;

      INSERT INTO public.job_queue (
        organization_id, job_type, payload, idempotency_key
      )
      VALUES (
        v_organization_id,
        'workflow.resume',
        jsonb_build_object('workflow_run_id', v_workflow_run_id),
        'workflow-resume:' || p_approval_id::text
      )
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING;
    ELSE
      UPDATE public.workflow_runs
      SET status = 'failed',
          last_error = 'Approval rejected',
          finished_at = now(),
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object(
              'last_approval_id', p_approval_id,
              'last_approval_status', 'rejected'
            ),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'approval_id', p_approval_id,
    'status', p_decision,
    'workflow_run_id', v_workflow_run_id
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fail_job(p_job_id uuid, p_worker_id uuid, p_error text, p_retryable boolean DEFAULT true, p_retry_delay_seconds integer DEFAULT 60)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_status text;
BEGIN
  UPDATE public.job_queue
  SET
    status = CASE
      WHEN NOT coalesce(p_retryable, false) OR attempts >= max_attempts THEN 'failed'
      ELSE 'queued'
    END,
    run_at = CASE
      WHEN coalesce(p_retryable, false) AND attempts < max_attempts
        THEN now() + pg_catalog.make_interval(secs => least(greatest(coalesce(p_retry_delay_seconds, 60), 5), 3600))
      ELSE run_at
    END,
    last_error = pg_catalog.left(coalesce(p_error, 'Unknown job error'), 2000),
    dead_lettered_at = CASE
      WHEN NOT coalesce(p_retryable, false) OR attempts >= max_attempts THEN now()
      ELSE NULL
    END,
    locked_until = NULL,
    locked_by = NULL,
    updated_at = now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > now()
  RETURNING status INTO v_status;

  IF v_status IS NULL THEN
    RETURN 'lease_lost';
  END IF;

  IF v_status = 'failed' THEN
    RETURN 'dead_lettered';
  END IF;

  RETURN 'retry_scheduled';
END;
$function$
;

CREATE OR REPLACE FUNCTION public.is_org_member(p_organization_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.organization_memberships as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = (select auth.uid())
  );
$function$
;

CREATE OR REPLACE FUNCTION public.verify_worker_token(p_token text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_token IS NOT NULL
    AND pg_catalog.length(p_token) >= 32
    AND EXISTS (
      SELECT 1
      FROM vault.decrypted_secrets
      WHERE name = 'meridian_worker_cron_token'
        AND decrypted_secret = p_token
    );
$function$
;

CREATE OR REPLACE FUNCTION public.workspace_cash_summary(p_organization_id uuid)
 RETURNS TABLE(currency character, open_invoice_count bigint, overdue_invoice_count bigint, outstanding_amount numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select
    i.currency,
    count(*) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid),
    count(*) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid and i.due_date < current_date),
    coalesce(sum(i.total_amount - i.amount_paid) filter (where i.status not in ('paid','void','draft') and i.total_amount > i.amount_paid),0)::numeric
  from public.invoices i
  where i.organization_id = p_organization_id
    and public.is_org_member(p_organization_id)
  group by i.currency;
$function$
;

CREATE OR REPLACE FUNCTION public.workspace_record_counts(p_organization_id uuid)
 RETURNS TABLE(customer_count bigint, lead_count bigint, open_opportunity_count bigint, active_project_count bigint, open_task_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select
    (select count(*) from public.customers c where c.organization_id = p_organization_id),
    (select count(*) from public.leads l where l.organization_id = p_organization_id),
    (select count(*) from public.opportunities o where o.organization_id = p_organization_id and o.stage not in ('won','lost')),
    (select count(*) from public.projects p where p.organization_id = p_organization_id and p.status = 'active'),
    (select count(*) from public.tasks t where t.organization_id = p_organization_id and t.status not in ('completed','cancelled'))
  where public.is_org_member(p_organization_id);
$function$
;



-- ============================================================
-- 05_triggers.sql
-- ============================================================
CREATE TRIGGER audit_approvals AFTER INSERT OR DELETE OR UPDATE ON approvals FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_business_events AFTER INSERT OR DELETE OR UPDATE ON business_events FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_catalog_items AFTER INSERT OR DELETE OR UPDATE ON catalog_items FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_communications AFTER INSERT OR DELETE OR UPDATE ON communications FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_customers AFTER INSERT OR DELETE OR UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_import_jobs AFTER INSERT OR DELETE OR UPDATE ON import_jobs FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_integration_connections AFTER INSERT OR DELETE OR UPDATE ON integration_connections FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_invoice_items AFTER INSERT OR DELETE OR UPDATE ON invoice_items FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_invoices AFTER INSERT OR DELETE OR UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_job_queue AFTER INSERT OR DELETE OR UPDATE ON job_queue FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_leads AFTER INSERT OR DELETE OR UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_opportunities AFTER INSERT OR DELETE OR UPDATE ON opportunities FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_organization_memberships AFTER INSERT OR DELETE OR UPDATE ON organization_memberships FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_organizations AFTER INSERT OR DELETE OR UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_payment_allocations AFTER INSERT OR DELETE OR UPDATE ON payment_allocations FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_payments AFTER INSERT OR DELETE OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_project_milestones AFTER INSERT OR DELETE OR UPDATE ON project_milestones FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_projects AFTER INSERT OR DELETE OR UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_quote_items AFTER INSERT OR DELETE OR UPDATE ON quote_items FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_quotes AFTER INSERT OR DELETE OR UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_tasks AFTER INSERT OR DELETE OR UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_workflow_definitions AFTER INSERT OR DELETE OR UPDATE ON workflow_definitions FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER audit_workflow_runs AFTER INSERT OR DELETE OR UPDATE ON workflow_runs FOR EACH ROW EXECUTE FUNCTION private.write_audit_log();

CREATE TRIGGER touch_catalog_items BEFORE UPDATE ON catalog_items FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_customers BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_integration_connections BEFORE UPDATE ON integration_connections FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_invoices BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_job_queue BEFORE UPDATE ON job_queue FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_leads BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_opportunities BEFORE UPDATE ON opportunities FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_organizations BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_project_milestones BEFORE UPDATE ON project_milestones FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_projects BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_quotes BEFORE UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_tasks BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_workflow_definitions BEFORE UPDATE ON workflow_definitions FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER touch_workflow_runs BEFORE UPDATE ON workflow_runs FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();



-- ============================================================
-- 06_indexes.sql
-- ============================================================
CREATE INDEX audit_logs_org_time_idx ON public.audit_logs USING btree (organization_id, created_at DESC);

CREATE INDEX communications_org_customer_time_idx ON public.communications USING btree (organization_id, customer_id, occurred_at DESC);

CREATE INDEX customers_org_name_idx ON public.customers USING btree (organization_id, name);

CREATE INDEX events_org_entity_idx ON public.business_events USING btree (organization_id, entity_type, entity_id);

CREATE INDEX events_org_time_idx ON public.business_events USING btree (organization_id, occurred_at DESC);

CREATE INDEX idx_fk_approvals_0c775441b4 ON public.approvals USING btree (requested_by);

CREATE INDEX idx_fk_approvals_d54b3c4560 ON public.approvals USING btree (decided_by);

CREATE INDEX idx_fk_approvals_d57f886d42 ON public.approvals USING btree (organization_id, workflow_run_id);

CREATE INDEX idx_fk_audit_logs_cd0a261eea ON public.audit_logs USING btree (actor_user_id);

CREATE INDEX idx_fk_business_events_e464d65f41 ON public.business_events USING btree (actor_user_id);

CREATE INDEX idx_fk_communications_3344db42a7 ON public.communications USING btree (created_by);

CREATE INDEX idx_fk_communications_6f46f5d3c6 ON public.communications USING btree (organization_id, lead_id);

CREATE INDEX idx_fk_customers_a7d6ba917a ON public.customers USING btree (created_by);

CREATE INDEX idx_fk_import_jobs_b8598307e9 ON public.import_jobs USING btree (created_by);

CREATE INDEX idx_fk_integration_connections_6f6e000808 ON public.integration_connections USING btree (connected_by);

CREATE INDEX idx_fk_invoice_items_4a2592ce01 ON public.invoice_items USING btree (organization_id, invoice_id);

CREATE INDEX idx_fk_invoice_items_6bad705b35 ON public.invoice_items USING btree (organization_id);

CREATE INDEX idx_fk_invoices_76b25f1558 ON public.invoices USING btree (organization_id, project_id);

CREATE INDEX idx_fk_invoices_eb1a213e12 ON public.invoices USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_invoices_ec80995268 ON public.invoices USING btree (created_by);

CREATE INDEX idx_fk_leads_2f183eff8c ON public.leads USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_leads_ed93bf2c94 ON public.leads USING btree (created_by);

CREATE INDEX idx_fk_leads_fa84d91906 ON public.leads USING btree (owner_user_id);

CREATE INDEX idx_fk_opportunities_243ffa6d5f ON public.opportunities USING btree (owner_user_id);

CREATE INDEX idx_fk_opportunities_455292d8ac ON public.opportunities USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_opportunities_8cfdbf148d ON public.opportunities USING btree (created_by);

CREATE INDEX idx_fk_opportunities_fca520d275 ON public.opportunities USING btree (organization_id, lead_id);

CREATE INDEX idx_fk_organization_memberships_628194498a ON public.organization_memberships USING btree (invited_by);

CREATE INDEX idx_fk_organizations_3c3fe7c18d ON public.organizations USING btree (created_by);

CREATE INDEX idx_fk_payment_allocations_969a7eaaeb ON public.payment_allocations USING btree (organization_id, invoice_id);

CREATE INDEX idx_fk_payments_6197a509da ON public.payments USING btree (created_by);

CREATE INDEX idx_fk_projects_545d14f3ed ON public.projects USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_projects_7cd20fb57f ON public.projects USING btree (organization_id, opportunity_id);

CREATE INDEX idx_fk_projects_842e84fb0a ON public.projects USING btree (created_by);

CREATE INDEX idx_fk_quote_items_1e8ebbbe00 ON public.quote_items USING btree (organization_id, quote_id);

CREATE INDEX idx_fk_quote_items_8fea96c8f0 ON public.quote_items USING btree (organization_id, catalog_item_id);

CREATE INDEX idx_fk_quotes_5f261e73b4 ON public.quotes USING btree (created_by);

CREATE INDEX idx_fk_quotes_6bc7cd0385 ON public.quotes USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_quotes_fa7a56e2d2 ON public.quotes USING btree (organization_id, opportunity_id);

CREATE INDEX idx_fk_tasks_106dd66bba ON public.tasks USING btree (organization_id, customer_id);

CREATE INDEX idx_fk_tasks_453e303961 ON public.tasks USING btree (organization_id, project_id);

CREATE INDEX idx_fk_tasks_81971ae16b ON public.tasks USING btree (created_by);

CREATE INDEX idx_fk_tasks_8cc0cb837c ON public.tasks USING btree (assignee_user_id);

CREATE INDEX idx_fk_workflow_definitions_ff4ad9156a ON public.workflow_definitions USING btree (created_by);

CREATE INDEX idx_fk_workflow_runs_c614297af5 ON public.workflow_runs USING btree (organization_id, workflow_id);

CREATE INDEX idx_fk_workflow_runs_e7375ef526 ON public.workflow_runs USING btree (organization_id, trigger_event_id);

CREATE INDEX invoices_org_status_due_idx ON public.invoices USING btree (organization_id, status, due_date);

CREATE INDEX jobs_ready_idx ON public.job_queue USING btree (status, run_at) WHERE (status = ANY (ARRAY['queued'::text, 'failed'::text]));

CREATE INDEX leads_org_status_followup_idx ON public.leads USING btree (organization_id, status, next_follow_up_at);

CREATE INDEX milestones_org_project_due_idx ON public.project_milestones USING btree (organization_id, project_id, due_at);

CREATE INDEX opportunities_org_stage_idx ON public.opportunities USING btree (organization_id, stage, expected_close_at);

CREATE INDEX organization_memberships_user_idx ON public.organization_memberships USING btree (user_id, organization_id);

CREATE INDEX payments_org_customer_date_idx ON public.payments USING btree (organization_id, customer_id, payment_date);

CREATE INDEX projects_org_status_due_idx ON public.projects USING btree (organization_id, status, due_on);

CREATE INDEX quotes_org_status_idx ON public.quotes USING btree (organization_id, status, valid_until);

CREATE INDEX tasks_org_status_due_idx ON public.tasks USING btree (organization_id, status, due_at);

CREATE INDEX workflow_runs_queue_idx ON public.workflow_runs USING btree (status, available_at) WHERE (status = ANY (ARRAY['queued'::text, 'failed'::text]));

CREATE UNIQUE INDEX job_queue_workflow_run_unique ON public.job_queue USING btree (organization_id, ((payload ->> 'workflow_run_id'::text))) WHERE ((job_type = 'workflow.execute'::text) AND (payload ? 'workflow_run_id'::text) AND (status = ANY (ARRAY['queued'::text, 'running'::text])));



-- ============================================================
-- 07_rls.sql
-- ============================================================
alter table public.approvals enable row level security;

alter table public.audit_logs enable row level security;

alter table public.business_events enable row level security;

alter table public.catalog_items enable row level security;

alter table public.communications enable row level security;

alter table public.customers enable row level security;

alter table public.import_jobs enable row level security;

alter table public.integration_connections enable row level security;

alter table public.invoice_items enable row level security;

alter table public.invoices enable row level security;

alter table public.job_queue enable row level security;

alter table public.leads enable row level security;

alter table public.opportunities enable row level security;

alter table public.organization_memberships enable row level security;

alter table public.organizations enable row level security;

alter table public.payment_allocations enable row level security;

alter table public.payments enable row level security;

alter table public.project_milestones enable row level security;

alter table public.projects enable row level security;

alter table public.quote_items enable row level security;

alter table public.quotes enable row level security;

alter table public.tasks enable row level security;

alter table public.workflow_definitions enable row level security;

alter table public.workflow_runs enable row level security;



-- ============================================================
-- 08_policies.sql
-- ============================================================
create policy "authenticated users create their own organizations" on public.organizations as permissive for insert to authenticated with check ((created_by = ( SELECT auth.uid() AS uid)));
create policy "creator establishes owner membership" on public.organization_memberships as permissive for insert to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND (role = 'owner'::text) AND (EXISTS ( SELECT 1
   FROM organizations o
  WHERE ((o.id = organization_memberships.organization_id) AND (o.created_by = ( SELECT auth.uid() AS uid)))))));
create policy "members and creators read their organizations" on public.organizations as permissive for select to authenticated using (((created_by = ( SELECT auth.uid() AS uid)) OR is_org_member(id)));
create policy "members read own membership rows" on public.organization_memberships as permissive for select to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "owners and admins update organizations" on public.organizations as permissive for update to authenticated using ((EXISTS ( SELECT 1
   FROM organization_memberships membership
  WHERE ((membership.organization_id = organizations.id) AND (membership.user_id = ( SELECT auth.uid() AS uid)) AND (membership.role = ANY (ARRAY['owner'::text, 'admin'::text])))))) with check ((EXISTS ( SELECT 1
   FROM organization_memberships membership
  WHERE ((membership.organization_id = organizations.id) AND (membership.user_id = ( SELECT auth.uid() AS uid)) AND (membership.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
create policy approvals_members_select on public.approvals as permissive for select to authenticated using (is_org_member(organization_id));
create policy audit_logs_members_select on public.audit_logs as permissive for select to authenticated using (is_org_member(organization_id));
create policy business_events_members_insert on public.business_events as permissive for insert to authenticated with check ((is_org_member(organization_id) AND ((actor_user_id IS NULL) OR (actor_user_id = ( SELECT auth.uid() AS uid)))));
create policy business_events_members_select on public.business_events as permissive for select to authenticated using (is_org_member(organization_id));
create policy catalog_items_members_delete on public.catalog_items as permissive for delete to authenticated using (is_org_member(organization_id));
create policy catalog_items_members_insert on public.catalog_items as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy catalog_items_members_select on public.catalog_items as permissive for select to authenticated using (is_org_member(organization_id));
create policy catalog_items_members_update on public.catalog_items as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy communications_members_delete on public.communications as permissive for delete to authenticated using (is_org_member(organization_id));
create policy communications_members_insert on public.communications as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy communications_members_select on public.communications as permissive for select to authenticated using (is_org_member(organization_id));
create policy communications_members_update on public.communications as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy customers_members_delete on public.customers as permissive for delete to authenticated using (is_org_member(organization_id));
create policy customers_members_insert on public.customers as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy customers_members_select on public.customers as permissive for select to authenticated using (is_org_member(organization_id));
create policy customers_members_update on public.customers as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy import_jobs_members_delete on public.import_jobs as permissive for delete to authenticated using (is_org_member(organization_id));
create policy import_jobs_members_insert on public.import_jobs as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy import_jobs_members_select on public.import_jobs as permissive for select to authenticated using (is_org_member(organization_id));
create policy import_jobs_members_update on public.import_jobs as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy integration_connections_members_delete on public.integration_connections as permissive for delete to authenticated using (is_org_member(organization_id));
create policy integration_connections_members_insert on public.integration_connections as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy integration_connections_members_select on public.integration_connections as permissive for select to authenticated using (is_org_member(organization_id));
create policy integration_connections_members_update on public.integration_connections as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy invoice_items_members_delete on public.invoice_items as permissive for delete to authenticated using (is_org_member(organization_id));
create policy invoice_items_members_insert on public.invoice_items as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy invoice_items_members_select on public.invoice_items as permissive for select to authenticated using (is_org_member(organization_id));
create policy invoice_items_members_update on public.invoice_items as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy invoices_members_delete on public.invoices as permissive for delete to authenticated using (is_org_member(organization_id));
create policy invoices_members_insert on public.invoices as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy invoices_members_select on public.invoices as permissive for select to authenticated using (is_org_member(organization_id));
create policy invoices_members_update on public.invoices as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy job_queue_members_insert on public.job_queue as permissive for insert to authenticated with check ((is_org_member(organization_id) AND (status = 'queued'::text) AND (attempts = 0) AND (locked_until IS NULL) AND (locked_by IS NULL) AND (completed_at IS NULL) AND (dead_lettered_at IS NULL)));
create policy job_queue_members_select on public.job_queue as permissive for select to authenticated using (is_org_member(organization_id));
create policy leads_members_delete on public.leads as permissive for delete to authenticated using (is_org_member(organization_id));
create policy leads_members_insert on public.leads as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy leads_members_select on public.leads as permissive for select to authenticated using (is_org_member(organization_id));
create policy leads_members_update on public.leads as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy opportunities_members_delete on public.opportunities as permissive for delete to authenticated using (is_org_member(organization_id));
create policy opportunities_members_insert on public.opportunities as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy opportunities_members_select on public.opportunities as permissive for select to authenticated using (is_org_member(organization_id));
create policy opportunities_members_update on public.opportunities as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy payment_allocations_members_delete on public.payment_allocations as permissive for delete to authenticated using (is_org_member(organization_id));
create policy payment_allocations_members_insert on public.payment_allocations as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy payment_allocations_members_select on public.payment_allocations as permissive for select to authenticated using (is_org_member(organization_id));
create policy payment_allocations_members_update on public.payment_allocations as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy payments_members_delete on public.payments as permissive for delete to authenticated using (is_org_member(organization_id));
create policy payments_members_insert on public.payments as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy payments_members_select on public.payments as permissive for select to authenticated using (is_org_member(organization_id));
create policy payments_members_update on public.payments as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy project_milestones_members_delete on public.project_milestones as permissive for delete to authenticated using (is_org_member(organization_id));
create policy project_milestones_members_insert on public.project_milestones as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy project_milestones_members_select on public.project_milestones as permissive for select to authenticated using (is_org_member(organization_id));
create policy project_milestones_members_update on public.project_milestones as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy projects_members_delete on public.projects as permissive for delete to authenticated using (is_org_member(organization_id));
create policy projects_members_insert on public.projects as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy projects_members_select on public.projects as permissive for select to authenticated using (is_org_member(organization_id));
create policy projects_members_update on public.projects as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy quote_items_members_delete on public.quote_items as permissive for delete to authenticated using (is_org_member(organization_id));
create policy quote_items_members_insert on public.quote_items as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy quote_items_members_select on public.quote_items as permissive for select to authenticated using (is_org_member(organization_id));
create policy quote_items_members_update on public.quote_items as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy quotes_members_delete on public.quotes as permissive for delete to authenticated using (is_org_member(organization_id));
create policy quotes_members_insert on public.quotes as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy quotes_members_select on public.quotes as permissive for select to authenticated using (is_org_member(organization_id));
create policy quotes_members_update on public.quotes as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy tasks_members_delete on public.tasks as permissive for delete to authenticated using (is_org_member(organization_id));
create policy tasks_members_insert on public.tasks as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy tasks_members_select on public.tasks as permissive for select to authenticated using (is_org_member(organization_id));
create policy tasks_members_update on public.tasks as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy workflow_definitions_members_delete on public.workflow_definitions as permissive for delete to authenticated using (is_org_member(organization_id));
create policy workflow_definitions_members_insert on public.workflow_definitions as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy workflow_definitions_members_select on public.workflow_definitions as permissive for select to authenticated using (is_org_member(organization_id));
create policy workflow_definitions_members_update on public.workflow_definitions as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy workflow_runs_members_delete on public.workflow_runs as permissive for delete to authenticated using (is_org_member(organization_id));
create policy workflow_runs_members_insert on public.workflow_runs as permissive for insert to authenticated with check (is_org_member(organization_id));
create policy workflow_runs_members_select on public.workflow_runs as permissive for select to authenticated using (is_org_member(organization_id));
create policy workflow_runs_members_update on public.workflow_runs as permissive for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));


-- ============================================================
-- 09_views.sql
-- ============================================================
-- No objects returned for this section.


-- ============================================================
-- 10_grants.sql
-- ============================================================
grant DELETE on table public.approvals to postgres with grant option;
grant DELETE on table public.audit_logs to postgres with grant option;
grant DELETE on table public.business_events to postgres with grant option;
grant DELETE on table public.catalog_items to authenticated;
grant DELETE on table public.catalog_items to postgres with grant option;
grant DELETE on table public.communications to authenticated;
grant DELETE on table public.communications to postgres with grant option;
grant DELETE on table public.customers to authenticated;
grant DELETE on table public.customers to postgres with grant option;
grant DELETE on table public.import_jobs to authenticated;
grant DELETE on table public.import_jobs to postgres with grant option;
grant DELETE on table public.integration_connections to authenticated;
grant DELETE on table public.integration_connections to postgres with grant option;
grant DELETE on table public.invoice_items to authenticated;
grant DELETE on table public.invoice_items to postgres with grant option;
grant DELETE on table public.invoices to authenticated;
grant DELETE on table public.invoices to postgres with grant option;
grant DELETE on table public.job_queue to authenticated;
grant DELETE on table public.job_queue to postgres with grant option;
grant DELETE on table public.leads to authenticated;
grant DELETE on table public.leads to postgres with grant option;
grant DELETE on table public.opportunities to authenticated;
grant DELETE on table public.opportunities to postgres with grant option;
grant DELETE on table public.organization_memberships to postgres with grant option;
grant DELETE on table public.organizations to postgres with grant option;
grant DELETE on table public.payment_allocations to authenticated;
grant DELETE on table public.payment_allocations to postgres with grant option;
grant DELETE on table public.payments to authenticated;
grant DELETE on table public.payments to postgres with grant option;
grant DELETE on table public.project_milestones to authenticated;
grant DELETE on table public.project_milestones to postgres with grant option;
grant DELETE on table public.projects to authenticated;
grant DELETE on table public.projects to postgres with grant option;
grant DELETE on table public.quote_items to authenticated;
grant DELETE on table public.quote_items to postgres with grant option;
grant DELETE on table public.quotes to authenticated;
grant DELETE on table public.quotes to postgres with grant option;
grant DELETE on table public.tasks to authenticated;
grant DELETE on table public.tasks to postgres with grant option;
grant DELETE on table public.workflow_definitions to authenticated;
grant DELETE on table public.workflow_definitions to postgres with grant option;
grant DELETE on table public.workflow_runs to authenticated;
grant DELETE on table public.workflow_runs to postgres with grant option;
grant INSERT on table public.approvals to postgres with grant option;
grant INSERT on table public.approvals to service_role;
grant INSERT on table public.audit_logs to postgres with grant option;
grant INSERT on table public.business_events to authenticated;
grant INSERT on table public.business_events to postgres with grant option;
grant INSERT on table public.business_events to service_role;
grant INSERT on table public.catalog_items to authenticated;
grant INSERT on table public.catalog_items to postgres with grant option;
grant INSERT on table public.communications to authenticated;
grant INSERT on table public.communications to postgres with grant option;
grant INSERT on table public.customers to authenticated;
grant INSERT on table public.customers to postgres with grant option;
grant INSERT on table public.import_jobs to authenticated;
grant INSERT on table public.import_jobs to postgres with grant option;
grant INSERT on table public.integration_connections to authenticated;
grant INSERT on table public.integration_connections to postgres with grant option;
grant INSERT on table public.invoice_items to authenticated;
grant INSERT on table public.invoice_items to postgres with grant option;
grant INSERT on table public.invoices to authenticated;
grant INSERT on table public.invoices to postgres with grant option;
grant INSERT on table public.job_queue to authenticated;
grant INSERT on table public.job_queue to postgres with grant option;
grant INSERT on table public.leads to authenticated;
grant INSERT on table public.leads to postgres with grant option;
grant INSERT on table public.opportunities to authenticated;
grant INSERT on table public.opportunities to postgres with grant option;
grant INSERT on table public.organization_memberships to authenticated;
grant INSERT on table public.organization_memberships to postgres with grant option;
grant INSERT on table public.organizations to authenticated;
grant INSERT on table public.organizations to postgres with grant option;
grant INSERT on table public.payment_allocations to authenticated;
grant INSERT on table public.payment_allocations to postgres with grant option;
grant INSERT on table public.payments to authenticated;
grant INSERT on table public.payments to postgres with grant option;
grant INSERT on table public.project_milestones to authenticated;
grant INSERT on table public.project_milestones to postgres with grant option;
grant INSERT on table public.projects to authenticated;
grant INSERT on table public.projects to postgres with grant option;
grant INSERT on table public.quote_items to authenticated;
grant INSERT on table public.quote_items to postgres with grant option;
grant INSERT on table public.quotes to authenticated;
grant INSERT on table public.quotes to postgres with grant option;
grant INSERT on table public.tasks to authenticated;
grant INSERT on table public.tasks to postgres with grant option;
grant INSERT on table public.workflow_definitions to authenticated;
grant INSERT on table public.workflow_definitions to postgres with grant option;
grant INSERT on table public.workflow_runs to authenticated;
grant INSERT on table public.workflow_runs to postgres with grant option;
grant REFERENCES on table public.approvals to authenticated;
grant REFERENCES on table public.approvals to postgres with grant option;
grant REFERENCES on table public.approvals to service_role;
grant REFERENCES on table public.audit_logs to authenticated;
grant REFERENCES on table public.audit_logs to postgres with grant option;
grant REFERENCES on table public.audit_logs to service_role;
grant REFERENCES on table public.business_events to authenticated;
grant REFERENCES on table public.business_events to postgres with grant option;
grant REFERENCES on table public.business_events to service_role;
grant REFERENCES on table public.catalog_items to anon;
grant REFERENCES on table public.catalog_items to authenticated;
grant REFERENCES on table public.catalog_items to postgres with grant option;
grant REFERENCES on table public.catalog_items to service_role;
grant REFERENCES on table public.communications to anon;
grant REFERENCES on table public.communications to authenticated;
grant REFERENCES on table public.communications to postgres with grant option;
grant REFERENCES on table public.communications to service_role;
grant REFERENCES on table public.customers to authenticated;
grant REFERENCES on table public.customers to postgres with grant option;
grant REFERENCES on table public.customers to service_role;
grant REFERENCES on table public.import_jobs to authenticated;
grant REFERENCES on table public.import_jobs to postgres with grant option;
grant REFERENCES on table public.import_jobs to service_role;
grant REFERENCES on table public.integration_connections to authenticated;
grant REFERENCES on table public.integration_connections to postgres with grant option;
grant REFERENCES on table public.integration_connections to service_role;
grant REFERENCES on table public.invoice_items to authenticated;
grant REFERENCES on table public.invoice_items to postgres with grant option;
grant REFERENCES on table public.invoice_items to service_role;
grant REFERENCES on table public.invoices to authenticated;
grant REFERENCES on table public.invoices to postgres with grant option;
grant REFERENCES on table public.invoices to service_role;
grant REFERENCES on table public.job_queue to anon;
grant REFERENCES on table public.job_queue to authenticated;
grant REFERENCES on table public.job_queue to postgres with grant option;
grant REFERENCES on table public.job_queue to service_role;
grant REFERENCES on table public.leads to authenticated;
grant REFERENCES on table public.leads to postgres with grant option;
grant REFERENCES on table public.leads to service_role;
grant REFERENCES on table public.opportunities to authenticated;
grant REFERENCES on table public.opportunities to postgres with grant option;
grant REFERENCES on table public.opportunities to service_role;
grant REFERENCES on table public.organization_memberships to authenticated;
grant REFERENCES on table public.organization_memberships to postgres with grant option;
grant REFERENCES on table public.organization_memberships to service_role;
grant REFERENCES on table public.organizations to authenticated;
grant REFERENCES on table public.organizations to postgres with grant option;
grant REFERENCES on table public.organizations to service_role;
grant REFERENCES on table public.payment_allocations to authenticated;
grant REFERENCES on table public.payment_allocations to postgres with grant option;
grant REFERENCES on table public.payment_allocations to service_role;
grant REFERENCES on table public.payments to authenticated;
grant REFERENCES on table public.payments to postgres with grant option;
grant REFERENCES on table public.payments to service_role;
grant REFERENCES on table public.project_milestones to anon;
grant REFERENCES on table public.project_milestones to authenticated;
grant REFERENCES on table public.project_milestones to postgres with grant option;
grant REFERENCES on table public.project_milestones to service_role;
grant REFERENCES on table public.projects to authenticated;
grant REFERENCES on table public.projects to postgres with grant option;
grant REFERENCES on table public.projects to service_role;
grant REFERENCES on table public.quote_items to anon;
grant REFERENCES on table public.quote_items to authenticated;
grant REFERENCES on table public.quote_items to postgres with grant option;
grant REFERENCES on table public.quote_items to service_role;
grant REFERENCES on table public.quotes to anon;
grant REFERENCES on table public.quotes to authenticated;
grant REFERENCES on table public.quotes to postgres with grant option;
grant REFERENCES on table public.quotes to service_role;
grant REFERENCES on table public.tasks to authenticated;
grant REFERENCES on table public.tasks to postgres with grant option;
grant REFERENCES on table public.tasks to service_role;
grant REFERENCES on table public.workflow_definitions to authenticated;
grant REFERENCES on table public.workflow_definitions to postgres with grant option;
grant REFERENCES on table public.workflow_definitions to service_role;
grant REFERENCES on table public.workflow_runs to authenticated;
grant REFERENCES on table public.workflow_runs to postgres with grant option;
grant REFERENCES on table public.workflow_runs to service_role;
grant SELECT on table public.approvals to authenticated;
grant SELECT on table public.approvals to postgres with grant option;
grant SELECT on table public.approvals to service_role;
grant SELECT on table public.audit_logs to authenticated;
grant SELECT on table public.audit_logs to postgres with grant option;
grant SELECT on table public.business_events to authenticated;
grant SELECT on table public.business_events to postgres with grant option;
grant SELECT on table public.business_events to service_role;
grant SELECT on table public.catalog_items to authenticated;
grant SELECT on table public.catalog_items to postgres with grant option;
grant SELECT on table public.communications to authenticated;
grant SELECT on table public.communications to postgres with grant option;
grant SELECT on table public.customers to authenticated;
grant SELECT on table public.customers to postgres with grant option;
grant SELECT on table public.import_jobs to authenticated;
grant SELECT on table public.import_jobs to postgres with grant option;
grant SELECT on table public.integration_connections to authenticated;
grant SELECT on table public.integration_connections to postgres with grant option;
grant SELECT on table public.invoice_items to authenticated;
grant SELECT on table public.invoice_items to postgres with grant option;
grant SELECT on table public.invoices to authenticated;
grant SELECT on table public.invoices to postgres with grant option;
grant SELECT on table public.job_queue to authenticated;
grant SELECT on table public.job_queue to postgres with grant option;
grant SELECT on table public.leads to authenticated;
grant SELECT on table public.leads to postgres with grant option;
grant SELECT on table public.opportunities to authenticated;
grant SELECT on table public.opportunities to postgres with grant option;
grant SELECT on table public.organization_memberships to authenticated;
grant SELECT on table public.organization_memberships to postgres with grant option;
grant SELECT on table public.organizations to authenticated;
grant SELECT on table public.organizations to postgres with grant option;
grant SELECT on table public.payment_allocations to authenticated;
grant SELECT on table public.payment_allocations to postgres with grant option;
grant SELECT on table public.payments to authenticated;
grant SELECT on table public.payments to postgres with grant option;
grant SELECT on table public.project_milestones to authenticated;
grant SELECT on table public.project_milestones to postgres with grant option;
grant SELECT on table public.projects to authenticated;
grant SELECT on table public.projects to postgres with grant option;
grant SELECT on table public.quote_items to authenticated;
grant SELECT on table public.quote_items to postgres with grant option;
grant SELECT on table public.quotes to authenticated;
grant SELECT on table public.quotes to postgres with grant option;
grant SELECT on table public.tasks to authenticated;
grant SELECT on table public.tasks to postgres with grant option;
grant SELECT on table public.workflow_definitions to authenticated;
grant SELECT on table public.workflow_definitions to postgres with grant option;
grant SELECT on table public.workflow_definitions to service_role;
grant SELECT on table public.workflow_runs to authenticated;
grant SELECT on table public.workflow_runs to postgres with grant option;
grant SELECT on table public.workflow_runs to service_role;
grant TRIGGER on table public.approvals to authenticated;
grant TRIGGER on table public.approvals to postgres with grant option;
grant TRIGGER on table public.approvals to service_role;
grant TRIGGER on table public.audit_logs to authenticated;
grant TRIGGER on table public.audit_logs to postgres with grant option;
grant TRIGGER on table public.audit_logs to service_role;
grant TRIGGER on table public.business_events to authenticated;
grant TRIGGER on table public.business_events to postgres with grant option;
grant TRIGGER on table public.business_events to service_role;
grant TRIGGER on table public.catalog_items to anon;
grant TRIGGER on table public.catalog_items to authenticated;
grant TRIGGER on table public.catalog_items to postgres with grant option;
grant TRIGGER on table public.catalog_items to service_role;
grant TRIGGER on table public.communications to anon;
grant TRIGGER on table public.communications to authenticated;
grant TRIGGER on table public.communications to postgres with grant option;
grant TRIGGER on table public.communications to service_role;
grant TRIGGER on table public.customers to authenticated;
grant TRIGGER on table public.customers to postgres with grant option;
grant TRIGGER on table public.customers to service_role;
grant TRIGGER on table public.import_jobs to authenticated;
grant TRIGGER on table public.import_jobs to postgres with grant option;
grant TRIGGER on table public.import_jobs to service_role;
grant TRIGGER on table public.integration_connections to authenticated;
grant TRIGGER on table public.integration_connections to postgres with grant option;
grant TRIGGER on table public.integration_connections to service_role;
grant TRIGGER on table public.invoice_items to authenticated;
grant TRIGGER on table public.invoice_items to postgres with grant option;
grant TRIGGER on table public.invoice_items to service_role;
grant TRIGGER on table public.invoices to authenticated;
grant TRIGGER on table public.invoices to postgres with grant option;
grant TRIGGER on table public.invoices to service_role;
grant TRIGGER on table public.job_queue to anon;
grant TRIGGER on table public.job_queue to authenticated;
grant TRIGGER on table public.job_queue to postgres with grant option;
grant TRIGGER on table public.job_queue to service_role;
grant TRIGGER on table public.leads to authenticated;
grant TRIGGER on table public.leads to postgres with grant option;
grant TRIGGER on table public.leads to service_role;
grant TRIGGER on table public.opportunities to authenticated;
grant TRIGGER on table public.opportunities to postgres with grant option;
grant TRIGGER on table public.opportunities to service_role;
grant TRIGGER on table public.organization_memberships to authenticated;
grant TRIGGER on table public.organization_memberships to postgres with grant option;
grant TRIGGER on table public.organization_memberships to service_role;
grant TRIGGER on table public.organizations to authenticated;
grant TRIGGER on table public.organizations to postgres with grant option;
grant TRIGGER on table public.organizations to service_role;
grant TRIGGER on table public.payment_allocations to authenticated;
grant TRIGGER on table public.payment_allocations to postgres with grant option;
grant TRIGGER on table public.payment_allocations to service_role;
grant TRIGGER on table public.payments to authenticated;
grant TRIGGER on table public.payments to postgres with grant option;
grant TRIGGER on table public.payments to service_role;
grant TRIGGER on table public.project_milestones to anon;
grant TRIGGER on table public.project_milestones to authenticated;
grant TRIGGER on table public.project_milestones to postgres with grant option;
grant TRIGGER on table public.project_milestones to service_role;
grant TRIGGER on table public.projects to authenticated;
grant TRIGGER on table public.projects to postgres with grant option;
grant TRIGGER on table public.projects to service_role;
grant TRIGGER on table public.quote_items to anon;
grant TRIGGER on table public.quote_items to authenticated;
grant TRIGGER on table public.quote_items to postgres with grant option;
grant TRIGGER on table public.quote_items to service_role;
grant TRIGGER on table public.quotes to anon;
grant TRIGGER on table public.quotes to authenticated;
grant TRIGGER on table public.quotes to postgres with grant option;
grant TRIGGER on table public.quotes to service_role;
grant TRIGGER on table public.tasks to authenticated;
grant TRIGGER on table public.tasks to postgres with grant option;
grant TRIGGER on table public.tasks to service_role;
grant TRIGGER on table public.workflow_definitions to authenticated;
grant TRIGGER on table public.workflow_definitions to postgres with grant option;
grant TRIGGER on table public.workflow_definitions to service_role;
grant TRIGGER on table public.workflow_runs to authenticated;
grant TRIGGER on table public.workflow_runs to postgres with grant option;
grant TRIGGER on table public.workflow_runs to service_role;
grant TRUNCATE on table public.approvals to authenticated;
grant TRUNCATE on table public.approvals to postgres with grant option;
grant TRUNCATE on table public.approvals to service_role;
grant TRUNCATE on table public.audit_logs to authenticated;
grant TRUNCATE on table public.audit_logs to postgres with grant option;
grant TRUNCATE on table public.audit_logs to service_role;
grant TRUNCATE on table public.business_events to authenticated;
grant TRUNCATE on table public.business_events to postgres with grant option;
grant TRUNCATE on table public.business_events to service_role;
grant TRUNCATE on table public.catalog_items to anon;
grant TRUNCATE on table public.catalog_items to authenticated;
grant TRUNCATE on table public.catalog_items to postgres with grant option;
grant TRUNCATE on table public.catalog_items to service_role;
grant TRUNCATE on table public.communications to anon;
grant TRUNCATE on table public.communications to authenticated;
grant TRUNCATE on table public.communications to postgres with grant option;
grant TRUNCATE on table public.communications to service_role;
grant TRUNCATE on table public.customers to authenticated;
grant TRUNCATE on table public.customers to postgres with grant option;
grant TRUNCATE on table public.customers to service_role;
grant TRUNCATE on table public.import_jobs to authenticated;
grant TRUNCATE on table public.import_jobs to postgres with grant option;
grant TRUNCATE on table public.import_jobs to service_role;
grant TRUNCATE on table public.integration_connections to authenticated;
grant TRUNCATE on table public.integration_connections to postgres with grant option;
grant TRUNCATE on table public.integration_connections to service_role;
grant TRUNCATE on table public.invoice_items to authenticated;
grant TRUNCATE on table public.invoice_items to postgres with grant option;
grant TRUNCATE on table public.invoice_items to service_role;
grant TRUNCATE on table public.invoices to authenticated;
grant TRUNCATE on table public.invoices to postgres with grant option;
grant TRUNCATE on table public.invoices to service_role;
grant TRUNCATE on table public.job_queue to anon;
grant TRUNCATE on table public.job_queue to authenticated;
grant TRUNCATE on table public.job_queue to postgres with grant option;
grant TRUNCATE on table public.job_queue to service_role;
grant TRUNCATE on table public.leads to authenticated;
grant TRUNCATE on table public.leads to postgres with grant option;
grant TRUNCATE on table public.leads to service_role;
grant TRUNCATE on table public.opportunities to authenticated;
grant TRUNCATE on table public.opportunities to postgres with grant option;
grant TRUNCATE on table public.opportunities to service_role;
grant TRUNCATE on table public.organization_memberships to authenticated;
grant TRUNCATE on table public.organization_memberships to postgres with grant option;
grant TRUNCATE on table public.organization_memberships to service_role;
grant TRUNCATE on table public.organizations to authenticated;
grant TRUNCATE on table public.organizations to postgres with grant option;
grant TRUNCATE on table public.organizations to service_role;
grant TRUNCATE on table public.payment_allocations to authenticated;
grant TRUNCATE on table public.payment_allocations to postgres with grant option;
grant TRUNCATE on table public.payment_allocations to service_role;
grant TRUNCATE on table public.payments to authenticated;
grant TRUNCATE on table public.payments to postgres with grant option;
grant TRUNCATE on table public.payments to service_role;
grant TRUNCATE on table public.project_milestones to anon;
grant TRUNCATE on table public.project_milestones to authenticated;
grant TRUNCATE on table public.project_milestones to postgres with grant option;
grant TRUNCATE on table public.project_milestones to service_role;
grant TRUNCATE on table public.projects to authenticated;
grant TRUNCATE on table public.projects to postgres with grant option;
grant TRUNCATE on table public.projects to service_role;
grant TRUNCATE on table public.quote_items to anon;
grant TRUNCATE on table public.quote_items to authenticated;
grant TRUNCATE on table public.quote_items to postgres with grant option;
grant TRUNCATE on table public.quote_items to service_role;
grant TRUNCATE on table public.quotes to anon;
grant TRUNCATE on table public.quotes to authenticated;
grant TRUNCATE on table public.quotes to postgres with grant option;
grant TRUNCATE on table public.quotes to service_role;
grant TRUNCATE on table public.tasks to authenticated;
grant TRUNCATE on table public.tasks to postgres with grant option;
grant TRUNCATE on table public.tasks to service_role;
grant TRUNCATE on table public.workflow_definitions to authenticated;
grant TRUNCATE on table public.workflow_definitions to postgres with grant option;
grant TRUNCATE on table public.workflow_definitions to service_role;
grant TRUNCATE on table public.workflow_runs to authenticated;
grant TRUNCATE on table public.workflow_runs to postgres with grant option;
grant TRUNCATE on table public.workflow_runs to service_role;
grant UPDATE on table public.approvals to postgres with grant option;
grant UPDATE on table public.approvals to service_role;
grant UPDATE on table public.audit_logs to postgres with grant option;
grant UPDATE on table public.business_events to postgres with grant option;
grant UPDATE on table public.catalog_items to authenticated;
grant UPDATE on table public.catalog_items to postgres with grant option;
grant UPDATE on table public.communications to authenticated;
grant UPDATE on table public.communications to postgres with grant option;
grant UPDATE on table public.customers to authenticated;
grant UPDATE on table public.customers to postgres with grant option;
grant UPDATE on table public.import_jobs to authenticated;
grant UPDATE on table public.import_jobs to postgres with grant option;
grant UPDATE on table public.integration_connections to authenticated;
grant UPDATE on table public.integration_connections to postgres with grant option;
grant UPDATE on table public.invoice_items to authenticated;
grant UPDATE on table public.invoice_items to postgres with grant option;
grant UPDATE on table public.invoices to authenticated;
grant UPDATE on table public.invoices to postgres with grant option;
grant UPDATE on table public.job_queue to authenticated;
grant UPDATE on table public.job_queue to postgres with grant option;
grant UPDATE on table public.leads to authenticated;
grant UPDATE on table public.leads to postgres with grant option;
grant UPDATE on table public.opportunities to authenticated;
grant UPDATE on table public.opportunities to postgres with grant option;
grant UPDATE on table public.organization_memberships to postgres with grant option;
grant UPDATE on table public.organizations to authenticated;
grant UPDATE on table public.organizations to postgres with grant option;
grant UPDATE on table public.payment_allocations to authenticated;
grant UPDATE on table public.payment_allocations to postgres with grant option;
grant UPDATE on table public.payments to authenticated;
grant UPDATE on table public.payments to postgres with grant option;
grant UPDATE on table public.project_milestones to authenticated;
grant UPDATE on table public.project_milestones to postgres with grant option;
grant UPDATE on table public.projects to authenticated;
grant UPDATE on table public.projects to postgres with grant option;
grant UPDATE on table public.quote_items to authenticated;
grant UPDATE on table public.quote_items to postgres with grant option;
grant UPDATE on table public.quotes to authenticated;
grant UPDATE on table public.quotes to postgres with grant option;
grant UPDATE on table public.tasks to authenticated;
grant UPDATE on table public.tasks to postgres with grant option;
grant UPDATE on table public.workflow_definitions to authenticated;
grant UPDATE on table public.workflow_definitions to postgres with grant option;
grant UPDATE on table public.workflow_runs to authenticated;
grant UPDATE on table public.workflow_runs to postgres with grant option;
grant UPDATE on table public.workflow_runs to service_role;

