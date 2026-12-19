-- Assertions for Stage 5.1 migration on the disposable PostgreSQL fixture.
\set ON_ERROR_STOP on

insert into public.organizations(id) values
  ('10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002');
insert into auth.users(id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

insert into public.workflow_definitions
  (id, organization_id, name, trigger_type, definition, is_enabled, version)
values
  ('d1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Matching lead workflow', 'event', '{"trigger":{"event_type":"lead.created"},"steps":[]}'::jsonb, true, 1),
  ('d1000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Non-matching workflow', 'event', '{"trigger":{"event_type":"invoice.created"},"steps":[]}'::jsonb, true, 1),
  ('d2000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Other tenant workflow', 'event', '{"trigger":{"event_type":"lead.created"},"steps":[]}'::jsonb, true, 1);

set request.jwt.claim.sub = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
set app.org_id = '10000000-0000-0000-0000-000000000001';
set role authenticated;
insert into public.leads (organization_id, full_name, email, source, status, owner_user_id, created_by)
values ('10000000-0000-0000-0000-000000000001', 'Test Lead', 'lead@example.test', 'website', 'new', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
reset role;

do $main$
declare event_count integer; run_count integer; job_count integer; matching_run_count integer;
begin
  select count(*) into event_count from public.business_events where organization_id = '10000000-0000-0000-0000-000000000001' and event_type = 'lead.created';
  select count(*) into run_count from public.workflow_runs where organization_id = '10000000-0000-0000-0000-000000000001';
  select count(*) into job_count from public.job_queue where organization_id = '10000000-0000-0000-0000-000000000001' and job_type = 'workflow.execute';
  select count(*) into matching_run_count from public.workflow_runs wr join public.workflow_definitions wd on wd.id = wr.workflow_id where wd.name = 'Matching lead workflow';
  if event_count <> 1 then raise exception 'Expected exactly one lead.created event, got %', event_count; end if;
  if run_count <> 1 then raise exception 'Expected exactly one workflow run, got %', run_count; end if;
  if job_count <> 1 then raise exception 'Expected exactly one workflow.execute job, got %', job_count; end if;
  if matching_run_count <> 1 then raise exception 'Expected exactly one matching workflow run, got %', matching_run_count; end if;
  if exists (select 1 from public.workflow_runs wr join public.workflow_definitions wd on wd.id = wr.workflow_id where wd.name <> 'Matching lead workflow') then raise exception 'Dispatcher started a non-matching or cross-tenant workflow'; end if;
  if not exists (select 1 from public.job_queue jq join public.workflow_runs wr on wr.id::text = jq.payload->>'workflow_run_id' where jq.job_type = 'workflow.execute' and wr.organization_id = '10000000-0000-0000-0000-000000000001') then raise exception 'Queued job does not reference the created workflow run'; end if;
end;
$main$;

-- The run must retain the exact definition that matched the event, even if the
-- mutable workflow definition is edited after queueing.
do $snapshot$
declare captured_snapshot jsonb;
begin
  select input_snapshot into captured_snapshot from public.workflow_runs limit 1;
  if captured_snapshot #>> '{workflow_definition,trigger,event_type}' is distinct from 'lead.created' then
    raise exception 'Workflow definition was not frozen in the run input snapshot';
  end if;
  if captured_snapshot #>> '{workflow_version}' is distinct from '1' then
    raise exception 'Workflow version was not captured in the run input snapshot';
  end if;

  update public.workflow_definitions
  set definition = '{"trigger":{"event_type":"invoice.created"},"steps":[{"id":"changed","type":"event.emit","event_type":"changed.event"}]}'::jsonb
  where name = 'Matching lead workflow';

  if (select input_snapshot #>> '{workflow_definition,trigger,event_type}' from public.workflow_runs limit 1) is distinct from 'lead.created' then
    raise exception 'Editing the workflow changed an already queued execution snapshot';
  end if;
end;
$snapshot$;

do $priv$
begin
  if has_table_privilege('authenticated', 'public.business_events', 'INSERT') then raise exception 'authenticated still has business_events INSERT'; end if;
  if has_table_privilege('authenticated', 'public.workflow_definitions', 'INSERT') then raise exception 'authenticated still has workflow_definitions INSERT'; end if;
  if has_table_privilege('authenticated', 'public.workflow_runs', 'INSERT') then raise exception 'authenticated still has workflow_runs INSERT'; end if;
  if has_table_privilege('authenticated', 'public.job_queue', 'INSERT') then raise exception 'authenticated still has job_queue INSERT'; end if;
  if not has_table_privilege('authenticated', 'public.business_events', 'SELECT') then raise exception 'authenticated lost business_events SELECT'; end if;
  if not has_table_privilege('service_role', 'public.job_queue', 'INSERT') then raise exception 'service_role lost job_queue INSERT'; end if;
  if has_function_privilege('authenticated', 'public.publish_lead_created_event()', 'EXECUTE') then raise exception 'authenticated can execute trigger function directly'; end if;
  if not (select p.prosecdef and r.rolname = 'postgres' and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""'] from pg_proc p join pg_roles r on r.oid = p.proowner where p.oid = 'public.publish_lead_created_event()'::regprocedure) then raise exception 'Lead publisher is not postgres-owned SECURITY DEFINER with empty search_path'; end if;
  if not (select p.prosecdef and r.rolname = 'postgres' and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""'] from pg_proc p join pg_roles r on r.oid = p.proowner where p.oid = 'public.dispatch_business_event_to_workflows()'::regprocedure) then raise exception 'Dispatcher is not postgres-owned SECURITY DEFINER with empty search_path'; end if;
end;
$priv$;

insert into public.business_events (organization_id, event_type, schema_version, entity_type, entity_id, actor_user_id, payload, idempotency_key)
select organization_id, event_type, schema_version, entity_type, entity_id, actor_user_id, payload, idempotency_key
from public.business_events where event_type = 'lead.created'
on conflict (organization_id, idempotency_key) do nothing;

do $$
begin
  if (select count(*) from public.business_events where event_type = 'lead.created') <> 1 then raise exception 'Duplicate event was inserted'; end if;
  if (select count(*) from public.workflow_runs) <> 1 then raise exception 'Duplicate workflow run was created'; end if;
  if (select count(*) from public.job_queue where job_type = 'workflow.execute') <> 1 then raise exception 'Duplicate workflow job was created'; end if;
end;
$$;

insert into public.business_events (organization_id, event_type, schema_version, entity_type, entity_id, actor_user_id, payload, idempotency_key)
values ('10000000-0000-0000-0000-000000000001', 'lead.created', 1, 'lead', (select id from public.leads where full_name = 'Test Lead'), null, '{"_meridian_workflow_origin":{"workflow_run_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","step_id":"emit-lead"}}'::jsonb, 'workflow:bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb:emit-lead');

do $$
begin
  if (select count(*) from public.workflow_runs) <> 1 then raise exception 'Workflow-emitted event recursively created another workflow run'; end if;
  if (select count(*) from public.job_queue where job_type = 'workflow.execute') <> 1 then raise exception 'Workflow-emitted event recursively created another queue job'; end if;
end;
$$;

select 'STAGE_5_1_TESTS_PASSED' as result;
