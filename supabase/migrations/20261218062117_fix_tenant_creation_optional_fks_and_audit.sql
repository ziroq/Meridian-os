-- Recovered from supabase_migrations.schema_migrations (applied SQL).
drop policy if exists "members read their organizations" on public.organizations;
create policy "members and creators read their organizations"
on public.organizations for select to authenticated
using (created_by = (select auth.uid()) or public.is_org_member(id));

alter table public.leads drop constraint if exists leads_organization_id_customer_id_fkey;
alter table public.leads add constraint leads_organization_id_customer_id_fkey
  foreign key (organization_id, customer_id) references public.customers(organization_id,id) on delete set null (customer_id);

alter table public.opportunities drop constraint if exists opportunities_organization_id_lead_id_fkey;
alter table public.opportunities add constraint opportunities_organization_id_lead_id_fkey
  foreign key (organization_id, lead_id) references public.leads(organization_id,id) on delete set null (lead_id);

alter table public.projects drop constraint if exists projects_organization_id_opportunity_id_fkey;
alter table public.projects add constraint projects_organization_id_opportunity_id_fkey
  foreign key (organization_id, opportunity_id) references public.opportunities(organization_id,id) on delete set null (opportunity_id);

alter table public.tasks drop constraint if exists tasks_organization_id_project_id_fkey;
alter table public.tasks add constraint tasks_organization_id_project_id_fkey
  foreign key (organization_id, project_id) references public.projects(organization_id,id) on delete set null (project_id);
alter table public.tasks drop constraint if exists tasks_organization_id_customer_id_fkey;
alter table public.tasks add constraint tasks_organization_id_customer_id_fkey
  foreign key (organization_id, customer_id) references public.customers(organization_id,id) on delete set null (customer_id);

alter table public.invoices drop constraint if exists invoices_organization_id_project_id_fkey;
alter table public.invoices add constraint invoices_organization_id_project_id_fkey
  foreign key (organization_id, project_id) references public.projects(organization_id,id) on delete set null (project_id);

alter table public.workflow_runs drop constraint if exists workflow_runs_organization_id_workflow_id_fkey;
alter table public.workflow_runs add constraint workflow_runs_organization_id_workflow_id_fkey
  foreign key (organization_id, workflow_id) references public.workflow_definitions(organization_id,id) on delete set null (workflow_id);
alter table public.workflow_runs drop constraint if exists workflow_runs_organization_id_trigger_event_id_fkey;
alter table public.workflow_runs add constraint workflow_runs_organization_id_trigger_event_id_fkey
  foreign key (organization_id, trigger_event_id) references public.business_events(organization_id,id) on delete set null (trigger_event_id);

alter table public.approvals drop constraint if exists approvals_organization_id_workflow_run_id_fkey;
alter table public.approvals add constraint approvals_organization_id_workflow_run_id_fkey
  foreign key (organization_id, workflow_run_id) references public.workflow_runs(organization_id,id) on delete set null (workflow_run_id);

drop policy if exists audit_logs_members_insert on public.audit_logs;
revoke insert, update, delete on public.audit_logs from authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_actor uuid;
  v_entity uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if tg_op = 'DELETE' then
    v_org := old.organization_id;
    v_entity := old.id;
    v_before := to_jsonb(old);
  elsif tg_op = 'UPDATE' then
    v_org := new.organization_id;
    v_entity := new.id;
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
  else
    v_org := new.organization_id;
    v_entity := new.id;
    v_after := to_jsonb(new);
  end if;

  v_actor := (select auth.uid());
  insert into public.audit_logs(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
  values (v_org, v_actor, lower(tg_op), tg_table_name, v_entity, v_before, v_after);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.write_audit_log() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','organization_memberships','customers','leads','opportunities','projects','tasks',
    'invoices','invoice_items','payments','payment_allocations','business_events','workflow_definitions',
    'workflow_runs','approvals','integration_connections','import_jobs'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', 'audit_'||t, t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit_log()', 'audit_'||t, t);
  end loop;
end $$;

grant select on public.audit_logs to authenticated;
