-- Recovered from supabase_migrations.schema_migrations (applied SQL).
-- Expire overdue approvals and stop their waiting workflow runs.
create or replace function public.expire_workflow_approvals()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer := 0;
begin
  with expired as (
    update public.approvals
       set status='expired',
           decided_at=pg_catalog.now(),
           decision_note=coalesce(decision_note,'Approval expired automatically')
     where status='pending'
       and expires_at is not null
       and expires_at<=pg_catalog.now()
    returning organization_id,workflow_run_id
  )
  update public.workflow_runs wr
     set status='failed',
         last_error='Approval expired before a decision was made',
         finished_at=pg_catalog.now(),
         updated_at=pg_catalog.now()
    from expired e
   where wr.organization_id=e.organization_id
     and wr.id=e.workflow_run_id
     and wr.status='waiting_approval';
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;
revoke all on function public.expire_workflow_approvals() from public,anon,authenticated;
grant execute on function public.expire_workflow_approvals() to service_role;
