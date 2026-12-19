# Stage 5.1 — Domain Event Production and Workflow Dispatch

**Status:** implementation contract drafted; not deployed.  
**Environment:** Meridian Supabase project `csprkdsiqbgvcuuiezsb`.  
**Branch:** `recovery/schema-baseline-reconstruction`.

## Objective

Complete the first transactional business-event path:

`leads INSERT` → `lead.created` event → matching enabled workflow → one workflow run → one durable `workflow.execute` job.

The business write, event publication, workflow-run creation and queue insertion must share the originating PostgreSQL transaction. A failure in any step must roll back the lead insert rather than leave a lead with silently missing automation.

## Live contracts verified on 2026-12-19

- `business_events` has `organization_id`, `event_type`, positive `schema_version`, `entity_type`, `entity_id`, `actor_user_id`, `occurred_at`, JSONB `payload` and `idempotency_key`.
- `business_events` has a unique constraint on `(organization_id, idempotency_key)`.
- `workflow_definitions` has `organization_id`, `trigger_type`, JSONB `definition`, `is_enabled` and `version`.
- `workflow_runs` has `organization_id`, `workflow_id`, `trigger_event_id`, `status`, `input_snapshot`, `output_snapshot` and attempt/timing/error fields. Status values include queued, running, waiting_approval, succeeded, failed and cancelled.
- `workflow_runs` currently has no unique constraint for one run per workflow/event. Add a unique index on `(organization_id, workflow_id, trigger_event_id)` for non-null trigger events.
- `job_queue` has a unique `(organization_id, idempotency_key)` constraint. Existing active-workflow-job protection is a partial unique index on `organization_id` and `payload->>'workflow_run_id'` for active `workflow.execute` jobs.
- The deployed worker expects `workflow.execute` payloads shaped as `{ "workflow_run_id": "<uuid>" }`.
- The worker must execute only the immutable `workflow_definition` and `workflow_version` captured in `workflow_runs.input_snapshot`; it must not re-read the mutable workflow definition during execution. Workflow editing/versioning remains disabled until the snapshot-based worker and its resume/approval behavior pass validation.

## Canonical first event

- Event type: `lead.created`
- Schema version: `1`
- Entity type: `lead`
- Entity ID: inserted lead UUID
- Idempotency key: `lead.created:<lead UUID>`
- Payload allowlist: `lead_id`, `full_name`, `email`, `source`, `status`, `owner_user_id`, `created_at`.
- Do not copy private notes or arbitrary client-supplied JSON into the event payload.
- Actor: `auth.uid()` captured during the originating authenticated lead insert.

## Workflow trigger contract

For the first event-driven workflow only:

- `trigger_type = 'event'`
- `definition.trigger.event_type = 'lead.created'`
- `definition.steps` remains the existing version-1 step array contract.
- Only enabled workflows in the same organization are eligible.
- Invalid/missing trigger configuration must not match.
- Manual workflows remain unaffected.

The two existing enabled smoke workflows use `trigger_type = 'manual'` and must not be auto-dispatched.

## Transactional implementation design

1. Add an AFTER INSERT trigger on `public.leads`. It inserts one `lead.created` row into `public.business_events`. The event insert uses the deterministic event idempotency key and an allowlisted payload.
2. Add an AFTER INSERT trigger on `public.business_events` that calls a narrowly scoped dispatcher. The dispatcher considers only `trigger_type = 'event'`, matching `definition.trigger.event_type`, enabled workflows, and the same organization.
3. For each match, insert a queued `workflow_runs` row linked to the triggering event. Store the event, workflow version, and complete `workflow_definition` JSON in `input_snapshot`. This is the immutable execution contract for that run.
4. Insert a `workflow.execute` job with payload `{workflow_run_id}` and idempotency key `workflow-event:<workflow UUID>:<event UUID>`.
5. Enforce run uniqueness with the new partial unique index. Use `ON CONFLICT DO NOTHING` only against the intended uniqueness constraint, then resolve the existing run before ensuring its queue job exists.
6. The live RLS inspection shows authenticated members currently have INSERT/UPDATE/DELETE table grants on workflow definitions and workflow runs, and INSERT/UPDATE/DELETE grants on job_queue (with policies limiting some operations). Authenticated members can insert workflow runs and queued jobs for their own organisation under the current INSERT policies. This is too permissive for a durable execution system: do not expose these tables as a general client write API.
7. The live business_events INSERT policy currently allows organisation members to publish arbitrary event types when actor_user_id is null or their own ID. Direct client event publication must be restricted so clients cannot forge trusted domain events.
8. Before enabling dispatch, harden direct table writes: keep client reads subject to tenant RLS; revoke authenticated direct writes to workflow_runs/job_queue and restrict workflow_definitions mutations to an authorised role/service path; prevent arbitrary client inserts into business_events. Preserve service_role worker access. Design narrow trigger/RPC entry points with explicit organisation-membership checks and fixed/empty search_path where SECURITY DEFINER is required.
9. The lead event publisher and dispatcher must be narrowly scoped, derive organisation scope from the inserted lead/event row, and never trust a caller-supplied organisation ID. Use fully qualified object references. The privilege model must be reviewed before deciding whether the trigger functions can remain SECURITY INVOKER or require a tightly scoped SECURITY DEFINER owner.
10. Keep all database objects in the same transaction. Do not call Edge Functions or external services from the trigger.
11. Keep the worker as the execution layer. Its one-minute scheduler remains near-real-time polling, not instantaneous execution.

## Security and rollout gates

- Verify the exact RLS policies for leads, business_events, workflow_runs and job_queue before writing the migration.
- The current grants/policies are too permissive for trusted workflow execution. Treat privilege hardening as part of the Stage 5.1 migration, not a later cleanup. Do not blindly switch functions to SECURITY DEFINER: use an empty search_path, fully qualified references, narrow execution rights and explicit tenant checks only where elevated privileges are genuinely required.
- Do not change existing SECURITY DEFINER functions or approval logic as part of this milestone.
- Do not use live customer data for tests. Use a dedicated synthetic organization/lead only after the migration has been reviewed.
- No production SQL is to be applied from this design document.

## Required acceptance tests

1. Insert one synthetic lead as an authenticated member: exactly one matching `lead.created` event appears.
2. With one enabled matching workflow: exactly one workflow run and one `workflow.execute` queue job appear.
3. With no matching workflow: the lead and event commit, with no run/job.
4. With two matching workflows: exactly two runs and two jobs, one per workflow.
5. Duplicate event delivery with the same organization/idempotency key creates no additional event, run or job.
6. A workflow in another organization is never selected.
7. Manual workflows are never selected by domain events.
8. An invalid trigger definition is ignored and produces an observable validation/dispatch diagnostic; it must not abort unrelated valid matches.
9. If dispatch fails, the lead and event transaction rolls back; no partial business write remains.
10. Worker processes the queued run and persists a terminal or waiting-approval state; failures remain visible through queue/run status.

## Not included in this first slice

- Customer/invoice event publication.
- Workflow builder UI.
- Arbitrary conditions.
- External email/SMS/WhatsApp delivery.
- General task creation action (worker currently supports only `event.emit` and `approval.request`).
- Workflow definition editing/version management.
- Production rollout.

## Current blockers

- The original migration source gap remains unresolved: 15 of 17 live migration SQL sources are absent from the inspected repository history.
- The recovery snapshot is forensic, not a validated clean-install baseline.
- The exact live RLS policies for all four tables must be reviewed alongside the implementation migration before deployment.
- The worker must eventually consume an immutable workflow definition snapshot to prevent edits from changing in-flight executions.

**Decision:** implement and test this narrow lead event path first. Do not mark Stage 5.1 complete until the acceptance tests pass in an isolated validation environment and the production rollout is explicitly reviewed.
