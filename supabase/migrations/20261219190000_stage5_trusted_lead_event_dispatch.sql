-- Stage 5.1: trusted lead.created event publication and workflow dispatch.
-- Prepared against the live Meridian schema on 2026-12-19.
-- DO NOT apply to production until reviewed and replay-tested in an isolated database.

begin;

-- One event may start a given workflow at most once per tenant.
do $$
begin
  if exists (
    select 1
    from public.workflow_runs
    where trigger_event_id is not null
    group by organization_id, workflow_id, trigger_event_id
    having count(*) > 1
  ) then
    raise exception 'Cannot add workflow event idempotency index: duplicate workflow/event runs already exist';
  end if;
end;
$$;

create unique index if not exists workflow_runs_org_workflow_event_unique
  on public.workflow_runs (organization_id, workflow_id, trigger_event_id)
  where trigger_event_id is not null;

-- Publish a trusted event from the authenticated lead insert transaction.
create or replace function public.publish_lead_created_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.business_events (
    organization_id,
    event_type,
    schema_version,
    entity_type,
    entity_id,
    actor_user_id,
    occurred_at,
    payload,
    idempotency_key
  )
  values (
    new.organization_id,
    'lead.created',
    1,
    'lead',
    new.id,
    auth.uid(),
    coalesce(new.created_at, pg_catalog.now()),
    pg_catalog.jsonb_build_object(
      'lead_id', new.id,
      'full_name', new.full_name,
      'email', new.email,
      'source', new.source,
      'status', new.status,
      'owner_user_id', new.owner_user_id,
      'created_at', new.created_at
    ),
    'lead.created:' || new.id::text
  )
  on conflict (organization_id, idempotency_key) do nothing;

  return new;
end;
$function$;

-- Dispatch only matching, enabled event-triggered workflows in the event's tenant.
create or replace function public.dispatch_business_event_to_workflows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  workflow_row record;
  workflow_run_id uuid;
begin
  for workflow_row in
    select
      wd.id,
      wd.organization_id,
      wd.version,
      wd.definition
    from public.workflow_definitions as wd
    where wd.organization_id = new.organization_id
      and wd.trigger_type = 'event'
      and wd.is_enabled = true
      and wd.definition #>> '{trigger,event_type}' = new.event_type
      -- Workflow-emitted events carry this reserved marker and cannot recursively
      -- retrigger workflows. Domain events such as lead.created remain dispatchable.
      and not (new.payload ? '_meridian_workflow_origin')
  loop
    workflow_run_id := null;

    insert into public.workflow_runs (
      organization_id,
      workflow_id,
      trigger_event_id,
      status,
      input_snapshot
    )
    values (
      new.organization_id,
      workflow_row.id,
      new.id,
      'queued',
      pg_catalog.jsonb_build_object(
        'event_id', new.id,
        'event_type', new.event_type,
        'event_schema_version', new.schema_version,
        'entity_type', new.entity_type,
        'entity_id', new.entity_id,
        'payload', new.payload,
        'workflow_version', workflow_row.version,
        'workflow_definition', workflow_row.definition
      )
    )
    on conflict (organization_id, workflow_id, trigger_event_id)
      where trigger_event_id is not null
      do nothing
    returning id into workflow_run_id;

    if workflow_run_id is null then
      select wr.id
      into workflow_run_id
      from public.workflow_runs as wr
      where wr.organization_id = new.organization_id
        and wr.workflow_id = workflow_row.id
        and wr.trigger_event_id = new.id;
    end if;

    if workflow_run_id is not null then
      insert into public.job_queue (
        organization_id,
        job_type,
        payload,
        status,
        idempotency_key
      )
      values (
        new.organization_id,
        'workflow.execute',
        pg_catalog.jsonb_build_object('workflow_run_id', workflow_run_id),
        'queued',
        'workflow-event:' || workflow_row.id::text || ':' || new.id::text
      )
      on conflict (organization_id, idempotency_key) do nothing;
    end if;
  end loop;

  return new;
end;
$function$;

drop trigger if exists leads_publish_created_event on public.leads;
create trigger leads_publish_created_event
after insert on public.leads
for each row execute function public.publish_lead_created_event();

drop trigger if exists business_events_dispatch_workflows on public.business_events;
create trigger business_events_dispatch_workflows
after insert on public.business_events
for each row execute function public.dispatch_business_event_to_workflows();

-- Internal execution tables are not browser-client write APIs.
-- Preserve tenant-scoped SELECT through existing RLS policies.
revoke all privileges on table public.business_events from authenticated;
revoke all privileges on table public.workflow_definitions from authenticated;
revoke all privileges on table public.workflow_runs from authenticated;
revoke all privileges on table public.job_queue from authenticated;

grant select on table public.business_events to authenticated;
grant select on table public.workflow_definitions to authenticated;
grant select on table public.workflow_runs to authenticated;
grant select on table public.job_queue to authenticated;

-- Trigger functions are invoked by their triggers, not as general RPC endpoints.
revoke all on function public.publish_lead_created_event() from public, anon, authenticated;
revoke all on function public.dispatch_business_event_to_workflows() from public, anon, authenticated;

commit;
