-- Recovered from supabase_migrations.schema_migrations (applied SQL).
-- Stage 5.2 operational task action and approval decision transaction.
-- Additive only: preserves existing workflow definitions, runs, tasks and approvals.

create table if not exists public.workflow_action_executions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_run_id uuid not null,
  step_id text not null,
  action_type text not null,
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  task_id uuid,
  result jsonb not null default '{}'::jsonb,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workflow_action_executions_run_fk
    foreign key (organization_id, workflow_run_id)
    references public.workflow_runs(organization_id, id) on delete cascade,
  constraint workflow_action_executions_task_fk
    foreign key (organization_id, task_id)
    references public.tasks(organization_id, id) on delete set null (task_id),
  constraint workflow_action_executions_step_unique
    unique (organization_id, workflow_run_id, step_id)
);

create index if not exists workflow_action_executions_org_created_idx
  on public.workflow_action_executions(organization_id, created_at desc);

alter table public.workflow_action_executions enable row level security;
drop policy if exists workflow_action_executions_members_select on public.workflow_action_executions;
create policy workflow_action_executions_members_select
  on public.workflow_action_executions for select
  using (public.is_org_member(organization_id));

grant select on public.workflow_action_executions to authenticated, service_role;
revoke insert, update, delete on public.workflow_action_executions from anon, authenticated;

create or replace function public.create_workflow_task_action(
  p_organization_id uuid,
  p_workflow_run_id uuid,
  p_step_id text,
  p_title text,
  p_description text default null,
  p_priority text default 'normal',
  p_assignee_user_id uuid default null,
  p_customer_id uuid default null,
  p_due_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_execution_id uuid;
  v_task_id uuid;
  v_existing public.workflow_action_executions%rowtype;
begin
  if p_organization_id is null or p_workflow_run_id is null
     or p_step_id is null or p_step_id !~ '^[a-zA-Z0-9_-]{1,80}$'
     or p_title is null or pg_catalog.length(pg_catalog.btrim(p_title)) not between 1 and 240 then
    raise exception 'Invalid task action input' using errcode = '22023';
  end if;
  if p_priority not in ('low','normal','high','urgent') then
    raise exception 'Invalid task priority' using errcode = '22023';
  end if;

  perform 1 from public.workflow_runs wr
   where wr.id = p_workflow_run_id
     and wr.organization_id = p_organization_id
     and wr.status in ('running','queued');
  if not found then
    raise exception 'Workflow run is not active in this organisation' using errcode = '42501';
  end if;

  if p_assignee_user_id is not null and not exists (
    select 1 from public.organization_memberships om
     where om.organization_id = p_organization_id and om.user_id = p_assignee_user_id
  ) then
    raise exception 'Task assignee is not a member of this organisation' using errcode = '23503';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers c
     where c.organization_id = p_organization_id and c.id = p_customer_id
  ) then
    raise exception 'Task customer is not in this organisation' using errcode = '23503';
  end if;

  insert into public.workflow_action_executions(
    organization_id, workflow_run_id, step_id, action_type, status
  ) values (
    p_organization_id, p_workflow_run_id, p_step_id, 'task.create', 'running'
  )
  on conflict (organization_id, workflow_run_id, step_id) do nothing
  returning id into v_execution_id;

  if v_execution_id is null then
    select * into v_existing
      from public.workflow_action_executions
     where organization_id = p_organization_id
       and workflow_run_id = p_workflow_run_id
       and step_id = p_step_id;
    if v_existing.status = 'succeeded' and v_existing.task_id is not null then
      return pg_catalog.jsonb_build_object(
        'execution_id', v_existing.id, 'task_id', v_existing.task_id,
        'status', 'succeeded', 'duplicate', true
      );
    end if;
    raise exception 'Task action is already being processed or previously failed; inspect the workflow run' using errcode = '55000';
  end if;

  insert into public.tasks(
    organization_id, title, description, status, priority,
    assignee_user_id, customer_id, due_at, created_by
  ) values (
    p_organization_id, pg_catalog.btrim(p_title), p_description, 'open', p_priority,
    p_assignee_user_id, p_customer_id, p_due_at, null
  ) returning id into v_task_id;

  update public.workflow_action_executions
     set status = 'succeeded',
         task_id = v_task_id,
         result = pg_catalog.jsonb_build_object('task_id', v_task_id),
         updated_at = pg_catalog.now()
   where id = v_execution_id;

  return pg_catalog.jsonb_build_object(
    'execution_id', v_execution_id, 'task_id', v_task_id,
    'status', 'succeeded', 'duplicate', false
  );
end;
$function$;

revoke all on function public.create_workflow_task_action(uuid,uuid,text,text,text,text,uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.create_workflow_task_action(uuid,uuid,text,text,text,text,uuid,uuid,timestamptz) to service_role;

create or replace function public.decide_workflow_approval(
  p_organization_id uuid,
  p_approval_id uuid,
  p_decision text,
  p_decision_note text,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_approval public.approvals%rowtype;
  v_run_id uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.organization_memberships om
     where om.organization_id = p_organization_id
       and om.user_id = p_actor_user_id
       and om.role in ('owner','admin')
  ) then
    raise exception 'Approval decisions require an organisation owner or admin' using errcode = '42501';
  end if;

  select * into v_approval
    from public.approvals
   where id = p_approval_id and organization_id = p_organization_id
   for update;
  if not found then
    raise exception 'Approval not found in this organisation' using errcode = 'P0002';
  end if;
  if v_approval.status <> 'pending' then
    raise exception 'Approval is no longer pending' using errcode = '55000';
  end if;
  if v_approval.expires_at is not null and v_approval.expires_at <= pg_catalog.now() then
    update public.approvals
       set status = 'expired', decided_at = pg_catalog.now(),
           decision_note = p_decision_note, decided_by = p_actor_user_id
     where id = p_approval_id and organization_id = p_organization_id;
    update public.workflow_runs
       set status = 'failed', last_error = 'Approval expired before a decision was made',
           finished_at = pg_catalog.now(), updated_at = pg_catalog.now()
     where id = v_approval.workflow_run_id and organization_id = p_organization_id
       and status = 'waiting_approval';
    return pg_catalog.jsonb_build_object('status','expired');
  end if;

  update public.approvals
     set status = p_decision, decided_at = pg_catalog.now(),
         decision_note = nullif(pg_catalog.left(p_decision_note,2000),''),
         decided_by = p_actor_user_id
   where id = p_approval_id and organization_id = p_organization_id;

  v_run_id := v_approval.workflow_run_id;
  if v_run_id is not null and p_decision = 'approved' then
    update public.workflow_runs
       set status = 'queued',
           output_snapshot = coalesce(output_snapshot,'{}'::jsonb)
             || pg_catalog.jsonb_build_object(
               'pending_approval_id', null,
               'waiting_step_index', v_approval.step_index,
               'resume_from_step_index', v_approval.step_index + 1
             ),
           last_error = null, updated_at = pg_catalog.now()
     where id = v_run_id and organization_id = p_organization_id
       and status = 'waiting_approval';

    if found then
      insert into public.job_queue(
        organization_id, job_type, payload, status, idempotency_key
      ) values (
        p_organization_id, 'workflow.resume',
        pg_catalog.jsonb_build_object('workflow_run_id',v_run_id),
        'queued', 'workflow-approval-resume:' || p_approval_id::text
      ) on conflict (organization_id,idempotency_key) do nothing;
    end if;
  elsif v_run_id is not null and p_decision = 'rejected' then
    update public.workflow_runs
       set status = 'cancelled',
           last_error = 'Approval rejected',
           finished_at = pg_catalog.now(), updated_at = pg_catalog.now()
     where id = v_run_id and organization_id = p_organization_id
       and status = 'waiting_approval';
  end if;

  return pg_catalog.jsonb_build_object('status',p_decision,'workflow_run_id',v_run_id);
end;
$function$;

revoke all on function public.decide_workflow_approval(uuid,uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function public.decide_workflow_approval(uuid,uuid,text,text,uuid) to service_role;

grant select on public.workflow_runs, public.approvals, public.job_queue, public.tasks to service_role;
