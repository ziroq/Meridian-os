-- Recovered from supabase_migrations.schema_migrations (applied SQL).
create table public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  item_type text not null default 'service' check (item_type in ('product','service')),
  name text not null,
  description text,
  sku text,
  unit_amount numeric(18,2) not null default 0 check (unit_amount >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,sku)
);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  opportunity_id uuid,
  quote_number text not null,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired','cancelled')),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  valid_until date,
  subtotal numeric(18,2) not null default 0 check (subtotal >= 0),
  tax_amount numeric(18,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(18,2) not null default 0 check (total_amount >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,quote_number),
  foreign key (organization_id,customer_id) references public.customers(organization_id,id),
  foreign key (organization_id,opportunity_id) references public.opportunities(organization_id,id) on delete set null (opportunity_id)
);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  quote_id uuid not null,
  catalog_item_id uuid,
  description text not null,
  quantity numeric(14,3) not null default 1 check (quantity > 0),
  unit_amount numeric(18,2) not null default 0 check (unit_amount >= 0),
  line_total numeric(18,2) generated always as (round(quantity * unit_amount,2)) stored,
  created_at timestamptz not null default now(),
  foreign key (organization_id,quote_id) references public.quotes(organization_id,id) on delete cascade,
  foreign key (organization_id,catalog_item_id) references public.catalog_items(organization_id,id) on delete set null (catalog_item_id)
);

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null,
  name text not null,
  status text not null default 'pending' check (status in ('pending','in_progress','blocked','completed')),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id,project_id) references public.projects(organization_id,id) on delete cascade
);

create table public.communications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  lead_id uuid,
  channel text not null check (channel in ('email','phone','sms','chat','meeting','social','other')),
  direction text not null check (direction in ('inbound','outbound','internal')),
  subject text,
  body text,
  occurred_at timestamptz not null default now(),
  external_reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (customer_id is not null or lead_id is not null),
  foreign key (organization_id,customer_id) references public.customers(organization_id,id) on delete set null (customer_id),
  foreign key (organization_id,lead_id) references public.leads(organization_id,id) on delete set null (lead_id)
);

create table public.job_queue (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  job_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 20),
  run_at timestamptz not null default now(),
  locked_until timestamptz,
  idempotency_key text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,idempotency_key)
);

create index quotes_org_status_idx on public.quotes(organization_id,status,valid_until);
create index communications_org_customer_time_idx on public.communications(organization_id,customer_id,occurred_at desc);
create index milestones_org_project_due_idx on public.project_milestones(organization_id,project_id,due_at);
create index jobs_ready_idx on public.job_queue(status,run_at) where status in ('queued','failed');

do $$
declare t text;
begin
  foreach t in array array['catalog_items','quotes','quote_items','project_milestones','communications','job_queue']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',t||'_members_select',t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_org_member(organization_id))',t||'_members_insert',t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id))',t||'_members_update',t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_org_member(organization_id))',t||'_members_delete',t);
  end loop;
end $$;

grant select,insert,update,delete on public.catalog_items,public.quotes,public.quote_items,public.project_milestones,public.communications,public.job_queue to authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public,anon,authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','customers','leads','opportunities','projects','tasks','invoices',
    'catalog_items','quotes','project_milestones','job_queue','workflow_definitions',
    'workflow_runs','integration_connections'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I','touch_'||t,t);
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()','touch_'||t,t);
  end loop;
end $$;

alter table public.business_events alter column actor_user_id set default auth.uid();
drop policy if exists business_events_members_insert on public.business_events;
create policy business_events_members_insert on public.business_events
for insert to authenticated
with check (public.is_org_member(organization_id) and (actor_user_id is null or actor_user_id = (select auth.uid())));

do $$
declare t text;
begin
  foreach t in array array['catalog_items','quotes','quote_items','project_milestones','communications','job_queue']
  loop
    execute format('drop trigger if exists %I on public.%I','audit_'||t,t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit_log()','audit_'||t,t);
  end loop;
end $$;
