-- Stage 5 integrity: role-enforced write policies.
-- Applied to project csprkdsiqbgvcuuiezsb after rollback-tested verification.
-- Viewers: read-only. Members: insert/update. Owners/admins: delete and integration/workflow changes.
-- Business events, job queue and workflow runs are server-written only.

create or replace function private.has_org_role(p_organization_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.organization_id = p_organization_id
      and m.user_id = (select auth.uid())
      and m.role = any(p_roles)
  );
$$;
revoke all on function private.has_org_role(uuid, text[]) from public, anon;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['customers','invoices','invoice_items','payments','payment_allocations','projects','project_milestones','tasks','quotes','quote_items','opportunities','catalog_items','import_jobs']
  loop
    execute format('drop policy if exists %I on public.%I', t||'_members_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_members_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_members_delete', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.is_org_editor(organization_id))', t||'_editors_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.is_org_editor(organization_id)) with check (private.is_org_editor(organization_id))', t||'_editors_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.has_org_role(organization_id, array[''owner'',''admin'']))', t||'_admins_delete', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['integration_connections','workflow_definitions']
  loop
    execute format('drop policy if exists %I on public.%I', t||'_members_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_members_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_members_delete', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.has_org_role(organization_id, array[''owner'',''admin'']))', t||'_admins_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.has_org_role(organization_id, array[''owner'',''admin''])) with check (private.has_org_role(organization_id, array[''owner'',''admin'']))', t||'_admins_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.has_org_role(organization_id, array[''owner'',''admin'']))', t||'_admins_delete', t);
  end loop;
end $$;

drop policy if exists workflow_runs_members_insert on public.workflow_runs;
drop policy if exists workflow_runs_members_update on public.workflow_runs;
drop policy if exists workflow_runs_members_delete on public.workflow_runs;
drop policy if exists business_events_members_insert on public.business_events;
drop policy if exists job_queue_members_insert on public.job_queue;
drop policy if exists workflow_action_executions_members_select on public.workflow_action_executions;
create policy workflow_action_executions_members_select on public.workflow_action_executions for select to authenticated using (public.is_org_member(organization_id));
