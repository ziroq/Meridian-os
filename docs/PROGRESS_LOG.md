# Meridian Engineering Progress Log

**Last verified:** 2026-12-21  
**Repository:** `ziroq/Meridian-os`  
**Active Supabase project:** `Meridian` / `csprkdsiqbgvcuuiezsb` (eu-west-1)  
**Current roadmap stage:** Stage 6 — Demand Engine  
**Current milestone:** Stage 6.1 — Lead Capture (implementation, CI and database migration passed; signed-in Preview acceptance pending)  
**Active hosting:** Cloudflare Pages Preview; Production auto-deploy remains disabled

This document is the handoff record for future work. Update it after every meaningful implementation or verification. Do not rely on chat history as the only record.

## 1. Product and engineering rules

Meridian is a multi-tenant Business Execution OS. Its shared operating model connects demand, revenue/customers, delivery, cash and intelligence/control.

Non-negotiable implementation rules:

1. Build the backend capability before presenting a UI as operational.
2. A table, function, navigation item or screen alone does not mean a feature is complete.
3. Mark a capability **Verified** only after its end-to-end acceptance tests pass against the intended environment.
4. Separate audit history (what changed) from business events (what happened and what should trigger work).
5. Separate queued execution from event detection and workflow trigger matching.
6. Use durable database-backed jobs; do not describe the current one-minute polling worker as instantaneous real-time execution.
7. Keep tenant isolation and authorisation in PostgreSQL/RLS and server-side code, not just in the UI.
8. Never expose service-role keys, worker tokens or provider secrets to the browser or repository.
9. Do not create duplicate tables/functions or overwrite working infrastructure before inspecting the live schema and source.
10. Use synthetic test data until tenant isolation and workflow safety have been verified.

## 2. Verified project state

### Frontend and repository

- React + TypeScript + Vite application exists in `src/`.
- Supabase client integration exists.
- `src/App.tsx` currently implements authentication UI, workspace selection/creation, customer creation/listing, invoice recording/listing, dashboard summaries and audit activity.
- The sidebar contains Demand, Revenue & Customers, Operations, Cash, Intelligence, Workflows, Integrations, Team, Reports and Settings navigation. Most of these are not complete operational modules; the app currently renders a foundation-status view for unfinished sections.
- The current customer creation flow inserts into `customers`; invoice creation inserts into `invoices`.
- The inspected frontend does not yet create leads or publish business events when customers/invoices are created.
- User manually tested signup: the confirmation email arrived, but landed in spam. This confirms delivery in that test, not inbox placement or complete email-recovery QA.

### Active Supabase project

Project `csprkdsiqbgvcuuiezsb` is `ACTIVE_HEALTHY`. Use this project only; a similarly named duplicate project exists under another connected account and must not be used.

The live public schema includes the shared business model and Stage 5 tables:

- `business_events`
- `workflow_definitions`
- `workflow_runs`
- `job_queue`
- `approvals`
- plus organisations/memberships, leads, customers, opportunities, communications, projects, milestones, tasks, quotes, invoices, payments, allocations, integration connections, import jobs and audit logs.

RLS is enabled on the inspected public tables. This must still be tested as separate users/tenants; enabled RLS alone is not proof of correct isolation.

### Live row counts at last inspection

These are environment snapshots, not product metrics:

| Table | Rows |
|---|---:|
| business_events | 4 |
| workflow_definitions | 2 |
| workflow_runs | 2 |
| job_queue | 4 |
| approvals | 1 |
| leads | 0 |
| customers | 1 |
| invoices | 0 |

At inspection, both workflow definitions were enabled, both workflow runs were succeeded, all four queue jobs were succeeded, and the one approval was approved. These records show that test execution has occurred; they do not prove the full customer-facing automation lifecycle.

### Worker and scheduler

- Edge Function `process-jobs` is deployed and ACTIVE, version 6.
- It authenticates requests using an `x-worker-token` verified through `verify_worker_token`; it uses the Supabase service-role key server-side.
- It claims up to 10 jobs with a 180-second lease using `claim_jobs`.
- Implemented job types: `system.health_check`, `workflow.execute`, `workflow.resume`.
- Queue completion and failure are persisted through `complete_job` and `fail_job`; retry delay is exponential and capped at one hour; non-retryable failures can be dead-lettered.
- Workflow execution currently supports only `event.emit` and `approval.request` step types, with a maximum of 25 steps and workflow definition version 1.
- Approval resume is represented in the worker.
- Active cron job `meridian-process-jobs` runs every minute (`* * * * *`). This is scheduled polling / near-real-time processing, not instant event-driven execution.
- Existing worker infrastructure is real, but the workflow engine is not yet a general action engine.

### Audit triggers versus business events

The live database has audit triggers across business tables, including customers, leads, invoices, tasks, workflow records and other domain tables. These write change history to `audit_logs`.

**Important:** these audit triggers are not equivalent to domain event publication. The inspected customer and invoice UI handlers write business rows directly. No automatic `customer.created` / `invoice.created` business-event publication or event-to-workflow dispatch was verified. The first Stage 5 task is to close this gap safely.

## 3. Stage-by-stage roadmap

| Stage | Scope | Status |
|---|---|---|
| 1 | Product specification and system design | Documented foundation complete |
| 2 | Engineering foundation | Application foundation exists; repeatable CI/deployment checks remain |
| 3 | Identity, organisations and multi-tenancy | Foundation implemented; email lifecycle, role management and cross-tenant tests remain |
| 4 | Unified business data model | Core schema and relationships implemented; imports and payment reconciliation remain |
| 5 | Event and workflow foundation | In progress — see detailed checklist below |
| 6 | Demand engine | Not started |
| 7 | Revenue engine | Not started |
| 8 | Delivery and operations engine | Not started |
| 9 | Cash recovery and revenue leakage control | Not started |
| 10 | Business intelligence and statistics | Not started |
| 11 | AI intelligence | Not started |
| 12 | Controlled/autonomous execution | Not started |
| 13 | Platform administration | Not started |
| 14 | Global readiness and launch | Not started |

Do not move to Stage 6 until Stage 5 acceptance criteria pass.

## 4. Stage 5 delivery checklist

### 5.1 Event production and dispatch — CURRENT

- [x] Event storage table and version/idempotency fields exist.
- [x] Audit log triggers record row changes.
- [ ] Define a canonical domain-event catalogue and payload schemas.
- [ ] Publish domain events from successful business operations (start with lead/customer/invoice creation and meaningful status changes).
- [ ] Ensure business write + event publication are atomic (prefer database transaction/trigger or transactional RPC; do not rely on two unrelated browser requests).
- [ ] Add idempotent event-to-workflow matching and durable enqueueing.
- [ ] Record event processing/dispatch outcome and make failures observable.
- [ ] Prove duplicate writes/events do not create duplicate workflow runs or actions.

**Acceptance:** one successful domain operation creates exactly one correctly scoped business event; matching enabled workflows enqueue once; duplicate delivery is safe; failures are visible and recoverable.

### 5.2 Workflow definition management

- [x] Workflow definition storage exists.
- [ ] Inspect and document the live definition JSON contract.
- [ ] Implement create/edit/duplicate/enable/disable/version operations with tenant permissions.
- [ ] Validate triggers, conditions, actions and supported step types before activation.
- [ ] Add workflow management UI only after backend contracts and permissions exist.

**Acceptance:** a tenant member with the right role can manage a valid workflow; unauthorised users cannot; invalid definitions cannot be activated.

### 5.3 Trigger and condition engine

- [ ] Match event type + tenant + enabled workflow.
- [ ] Evaluate explicit conditions against validated event payloads.
- [ ] Handle workflow version snapshots so later edits do not silently change an in-flight run.
- [ ] Apply idempotency at event, workflow-run and action levels.

**Acceptance:** the correct workflows run for matching events only; non-matching workflows do not run; retries and duplicate events do not duplicate runs.

### 5.4 Action registry and execution

- [x] Worker can emit an event and request an approval.
- [ ] Add safe, typed action handlers (initially create task, assign task/owner, update an allowed record, and internal notification).
- [ ] Enforce organisation scope and actor/role permissions in server-side execution.
- [ ] Validate action inputs and outputs.
- [ ] Record per-step status, result, timestamps and errors.
- [ ] Do not send external customer communications until consent, suppression, approval and provider handling are designed and tested.

**Acceptance:** a supported action changes the intended tenant record once, records evidence, and safely handles invalid input and retries.

### 5.5 Queue reliability and recovery

- [x] Durable queue schema, claim/lease, completion and failure primitives exist.
- [x] Retry scheduling and dead-letter path are implemented in the worker/database functions.
- [x] One-minute scheduled worker is active.
- [ ] Test lease expiry and reclaim.
- [ ] Test retryable and non-retryable failures.
- [ ] Test worker interruption, duplicate execution and idempotent recovery.
- [ ] Test cancellation and terminal-state handling.
- [ ] Add queue health and dead-letter visibility.

**Acceptance:** no job is silently lost; expired work can be reclaimed; duplicate execution does not duplicate side effects; terminal failures are visible.

### 5.6 Approval lifecycle

- [x] Approval records and worker approval-request/resume primitives exist.
- [ ] Verify decision permissions and role policy.
- [ ] Verify rejection, expiry, cancellation and resume behaviour.
- [ ] Build an approval inbox only after backend decisions are secured.
- [ ] Audit every decision and resume transition.

**Acceptance:** only authorised users can decide; each decision is immutable/auditable; a workflow resumes exactly once when approved and does not resume when rejected/expired.

### 5.7 Monitoring and operational UI

- [ ] Workflow list, run history and per-step details.
- [ ] Queue health, retry and dead-letter views.
- [ ] Approval inbox and decision history.
- [ ] Live UI updates where useful; database polling/Realtime must not be confused with execution.
- [ ] Useful error messages without exposing secrets or internal credentials.

### 5.8 Stage 5 release validation

- [ ] Automated tests for tenant isolation, event publication, dispatch, conditions, idempotency, actions, retries, leases, approvals and failure recovery.
- [ ] Browser QA for loading, empty, error and success states.
- [ ] Security advisor findings reviewed and remediated or explicitly accepted.
- [ ] Clean-environment migration replay proven from repository files.
- [ ] End-to-end lead-to-follow-up workflow passes with synthetic data.

## 5. First end-to-end vertical slice

Build and verify this single journey before adding more workflow features:

1. A lead is created inside a workspace.
2. The database atomically publishes `lead.created`.
3. The dispatcher finds enabled workflows for that event and tenant.
4. A durable `workflow.execute` job is enqueued idempotently.
5. The worker executes a supported `task.create` action.
6. The task is assigned according to explicit workflow configuration.
7. An internal notification is recorded (do not claim email/SMS delivery unless actually integrated and verified).
8. The workflow run and each step record final outcome and timestamps.
9. The UI shows the lead, created task and workflow execution evidence.

The lead table currently has zero rows and the inspected frontend does not yet expose lead creation, so the first slice includes a real lead-create operation rather than starting from a fake event.

## 6. Immediate next actions

1. **Do not edit the live database yet.** Inspect current column definitions, constraints, indexes, RLS policies, workflow JSON samples and the exact worker-related SQL functions.
2. Reconcile migration history: the live database reports 17 applied migrations, but the repository currently contains only two SQL migration files under `supabase/migrations/`. Do not invent migration files or assume the live schema can be rebuilt from Git. Pull/reconstruct the authoritative migration baseline using the supported Supabase CLI workflow, review it, and commit it.
3. Implement Stage 5.1 event publication + dispatch as a reviewed migration and server-side code change.
4. Add tests and verify the full lead-created → event → workflow-run → queue → task-created path.
5. Update this file and `docs/ROADMAP.md` with commit SHA, migration version, test evidence and remaining gaps.

## 7. Repository/database drift to resolve

- Live Supabase migration history contains 17 entries through `20261219182757_fix_organization_update_membership_policy`.
- Git currently contains only:
  - `20261219000000_fix_audit_log_organization_scope.sql`
  - `20261219000001_atomic_workspace_creation.sql`
- `docs/DATABASE.md` and `supabase/README.md` still describe only the earlier five migrations and are stale.
- Do not treat the two checked-in migration files as a complete reproducible database baseline.
- Keep credentials and worker secrets out of documentation.

## 8. Handoff protocol for every future chat

At the start of the next work session:

1. Read this file first, then `README.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md` and `docs/TESTING.md`.
2. Inspect the latest Git commit and working branch.
3. Confirm the active Supabase project is still `csprkdsiqbgvcuuiezsb`; never silently switch to the duplicate project.
4. Recheck the relevant live schema/function before changing it.
5. Continue from **Stage 5.1 — Event production and dispatch** unless this log records a newer verified milestone.
6. Make no live schema/code changes until the implementation plan and affected files are clear.
7. After work, update this log with what changed, what was tested, what passed/failed, exact commit and migration references, and the next task.

**Definition of done:** the system performs a real, tenant-safe business operation end to end, produces verifiable persisted evidence, handles failures safely, and has tests. A page that merely looks complete is not done.


## 9. Stage 5.1 schema audit — 2026-12-19

A deeper read-only inspection was completed after the initial documentation update.

### Confirmed database contracts

- `business_events` includes tenant ID, event type, schema version, entity type/ID, actor, occurrence time, JSON payload and an organisation-scoped unique idempotency key.
- `workflow_definitions` includes `trigger_type`, JSON `definition`, `is_enabled` and `version`. The two existing test definitions use `trigger_type = 'manual'`; there is no verified event-trigger convention in existing data.
- `workflow_runs` links to the tenant, workflow definition and optional trigger event. It has input/output snapshots and status/timing/error fields, but no direct idempotency-key column or unique constraint for one run per workflow/event.
- `job_queue` has an organisation-scoped unique idempotency key and a partial unique index preventing multiple active `workflow.execute` jobs for the same workflow_run_id.
- `leads` has the expected first-slice fields: full_name, email, phone, source, status, owner_user_id, next_follow_up_at, notes, created_by and timestamps.
- `tasks` supports title, description, status, priority, assignee, due date, optional customer/project links and creator.
- Existing lead/customer/task policies are organisation-member scoped. Workflow definition insert/update/delete policies currently allow any authenticated organisation member, so a stricter role policy is needed before a public workflow builder is released.
- Approval decisions are restricted in the function body to workspace owners/admins. The public `decide_approval` routine is SECURITY DEFINER and executable by authenticated users; its security boundary needs explicit review and tests before release.

### Existing workflow test data

The two enabled workflow definitions are smoke tests only:
- “Stage 5 worker smoke workflow” — manual trigger; emits two test events.
- “Stage 5 approval resume smoke test” — manual trigger; emits a test event, requests approval, then emits a completion event.

Neither is an automatically event-triggered business workflow.

### Architecture decision to apply in Stage 5.1

Use a database-transactional event path:

1. Domain table insert/update trigger writes a validated domain event to `business_events` in the same transaction as the business change.
2. A controlled dispatcher reacts to each inserted event, finds enabled workflows for the same organisation and matching event type, and creates a workflow run plus durable queue job.
3. Enforce one run per organisation/workflow/trigger-event with a database uniqueness constraint or equivalent transactional idempotency guard.
4. The worker remains responsible for execution; it should not be responsible for discovering unprocessed business events by scanning tables.
5. Keep the first vertical slice narrow: `lead.created` → workflow run → queued job → task creation. Add customer/invoice events only after the lead path passes.

The exact JSON trigger contract and dispatcher implementation must be documented before the migration is written. Do not infer a trigger schema from the two manual smoke tests.

### Current blocker before schema implementation

The repository migration directory is incomplete relative to the live 17-entry migration history. Follow the Supabase CLI's current documented remote-pull workflow and reconcile the baseline before committing the next schema migration. Do not apply speculative DDL directly to the live project.


## 10. Migration baseline recovery — next operational prerequisite

The current Supabase CLI v3 documentation confirms that:
- Database commands target the local stack by default; use an explicit `--remote=<project-ref>` for the hosted project.
- `supabase pull --dry-run` previews the pull without writing files or changing remote migration history.
- A real remote pull can write a schema migration and record the resulting schema state in the remote migration history; review its target and planned operations before confirming.

Reference: [Supabase CLI pull reference](https://supabase.com/docs/reference/cli/supabase-pull) and [CLI v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3).

A read-only CLI dry-run could not be executed from this chat environment. The Netlify Agent Runner was unavailable because the workspace has no remaining Agent Runner credits. No migration pull, database mutation or code deployment was attempted.

When a local terminal with the repository checkout is available, first run:
```bash
supabase --version
supabase link --project-ref csprkdsiqbgvcuuiezsb
supabase pull --dry-run --remote=csprkdsiqbgvcuuiezsb --with-migration-history
```

Inspect the reported target and planned file operations. Do not run the non-dry-run pull until the user has reviewed and approved the exact effects, especially the remote migration-history update. After the baseline is safely reconciled, continue with the Stage 5.1 event publication/dispatch migration.


## 11. Live-schema recovery snapshot — 2026-12-19

A read-only catalog extraction was completed against the correct active project `csprkdsiqbgvcuuiezsb`. A forensic snapshot was committed on branch `recovery/schema-baseline-reconstruction`:

- `supabase/recovery/live_schema_snapshot_20261219.sql`
- Snapshot includes reconstructed public base-table columns/defaults/constraints, public/private function definitions, public triggers, public indexes, public RLS enablement and policies, and public views.
- The SQL was generated from PostgreSQL catalogs, not recovered from the missing original migration files.
- Production was not modified.

**Recovery status: partial; not a verified migration baseline.** The snapshot is deliberately labelled forensic and must not be replayed as-is. Its table DDL is not yet dependency-ordered for foreign-key creation; extension/type/grant coverage and Supabase-managed dependencies require additional extraction; and no clean database replay has been run. The Supabase connector provides catalog inspection and SQL execution but no native `pg_dump`/schema-export operation or disposable clean database target in this workflow.

Do not mark migration recovery complete or start Stage 5.1 schema changes until a complete, dependency-ordered baseline is validated in a clean Supabase environment. Keep the active production database untouched. The next required work is to finish the missing catalog sections, normalize ordering and permissions, then validate replay; if no clean target can be provisioned, obtain a proper `pg_dump --schema-only` export through a database connection/CLI and use that as the authoritative baseline.


## 12. Expanded catalog reconstruction — 2026-12-19

The forensic snapshot was expanded and reorganized into separate sections so that all table objects can be created before foreign-key constraints are added:

- Extension declarations (observed extension names/versions)
- 24 public base-table definitions, including column types, defaults, identity/generated attributes and nullability
- Table constraints (primary, unique, check and foreign-key)
- Public and private function definitions
- Public triggers
- Public indexes
- RLS enablement/force settings and all public policies
- Public table grants

Snapshot file: `supabase/recovery/live_schema_snapshot_20261219.sql`  
Latest snapshot commit: `50b6e9af9a4d25be8e8d723dd9475808a7cc9f87`

This is materially more complete than the first extraction, but it is still **not a validated baseline**. Views were not returned by the catalog query; sequence inventory via `pg_sequences` returned no rows; custom public/private enum/domain types were not found. The artifact does not fully reproduce managed Supabase auth/storage schemas, storage buckets, publications, cron configuration, Edge Functions/secrets, object ownership, all default ACLs, comments or all non-table grants. Function and view dependency ordering also remains untested.

### Exact migration ledger inventory

The live database has 17 recorded migration versions. The first five are:
- `20261218062058_meridian_platform_foundation_stages_1_to_5`
- `20261218062117_fix_tenant_creation_optional_fks_and_audit`
- `20261218062139_complete_shared_customer_delivery_workflow_model`
- `20261218062355_add_rls_scoped_dashboard_summaries`
- `20261218062434_index_foreign_key_access_paths`

The remaining 12 are the two checked-in migration names plus ten Stage 5/permission changes recorded in the live ledger. The ledger records version/name only; it does not contain the original SQL text. No source SQL for the missing ten was recovered from the inspected Git branches.

### Clean replay validation gate

Supabase branch creation is available but requires explicit approval for a recurring branch compute charge. The current quoted rate is **US$0.01344 per hour** (approximately US$0.32 per 24 hours while running). No branch was created and no charge was incurred. A clean replay test remains blocked until a temporary validation branch is explicitly approved or a no-cost clean database/export route is provided.

**Status remains: recovery artifact committed; migration baseline not yet verified. Production unchanged.**


## 13. Zero-cost migration recovery pass — 2026-12-19

Continued migration recovery without provisioning a paid Supabase branch.

### Work completed

- Re-read the live 17-entry migration ledger from the correct Meridian project.
- Rechecked the recovery branch migration directory: only two SQL migration files are present.
- Confirmed the two checked-in migration filename versions (`20261219000000`, `20261219000001`) do not match the live ledger versions for the similarly named audit/workspace changes (`20261219101931`, `20261219103448`). Do not assume filename similarity proves migration identity.
- Searched accessible repository commit history for migration/schema/database/Stage 5 source. No original SQL for the other 15 live ledger entries was recovered in the inspected history.
- Ran a lightweight structural consistency scan over the forensic snapshot: 24 table definitions, 178 constraints, 11 function definitions, 37 triggers, 58 indexes, 78 policies, 24 RLS enablement statements and 591 grant statements. No duplicate table definitions or missing table targets for extracted constraints/policies were detected.
- Added `supabase/recovery/ZERO_COST_MIGRATION_RECOVERY_AUDIT_20261219.md` with the exact ledger, repository discrepancy, static scan results, coverage gaps and safe recovery sequence.

### Limits

The scan is a narrow text/structure check, not PostgreSQL parsing or execution. It does not prove SQL dependency correctness, permission correctness, Supabase provider configuration completeness, or clean-install replay. The forensic snapshot remains non-deployable and must not be applied to production.

### Safety and cost

- No Supabase branch created.
- No paid compute started.
- No production schema or data changed.
- No migration was applied.
- No claim of clean replay validation.

**Status:** partial recovery with documented static evidence. A reproducible migration baseline remains blocked on trusted recovery of the missing source or a complete authoritative schema-only export, followed by isolated replay validation.


### Follow-up live function comparison

A read-only comparison of the two available migration functions against the active database confirmed:
- `private.write_audit_log()` matches the checked-in audit function body; live execute privilege is limited to `postgres`.
- `public.create_workspace(text, text)` matches the checked-in validation/insert logic. The file explicitly states `SECURITY INVOKER`; the live function relies on PostgreSQL's default invoker mode, which is equivalent.
- Live execute privileges for `create_workspace` are limited to `authenticated` and `postgres`; no `anon` or `PUBLIC` execute grant was observed.

This strengthens confidence in the two available SQL files' function content and effective grants, but does not prove historical file identity or fix their version-prefix mismatch.


## 14. Provider environment and worker-source recovery — 2026-12-19

Completed a further read-only provider inventory and preserved the deployed worker source.

- Added `supabase/recovery/ENVIRONMENT_MANIFEST_20261219.md` covering installed extensions, cron schedule, Vault secret presence (value never read), Edge Function metadata, empty Storage bucket/publication inventories, worker RPC grants and advisor findings.
- Retrieved deployed `process-jobs` version 6 and committed its source to `supabase/functions/process-jobs/index.ts`.
- Compared the checked-in source against the deployed source in the same recovery pass; exact content match: **YES**.
- Confirmed the worker RPCs `verify_worker_token`, `claim_jobs`, `complete_job` and `fail_job` are SECURITY DEFINER, use an empty search_path, are owned by postgres, and are executable only by `service_role` and `postgres`.
- Confirmed the Vault secret name exists without reading its value.
- Confirmed one active once-per-minute cron job invokes the worker, no Storage buckets exist, and no tables are currently published through `pg_publication_tables`.
- Reviewed security warnings: leaked-password protection is disabled; `decide_approval` is SECURITY DEFINER and callable by authenticated users but checks owner/admin membership in its body; `pg_net` is in public and the cron depends on `net.http_post`. These require deliberate fixes and tests, not risky blind edits.
- Performance advisor reports 45 unused indexes. No indexes were dropped because the project has tiny test-data volumes and indexes may support future queries/foreign keys.

No production settings, schema, secrets, cron jobs, extensions or deployed functions were changed.


## 15. Stage 5.1 event-dispatch contract — 2026-12-19

Completed a fresh read-only inspection of the live Stage 5 contracts and the deployed worker source.

- Confirmed the first UI business writes still create customers/invoices directly; the application does not yet expose lead creation.
- Confirmed both current enabled workflows are manual smoke workflows, not event-triggered workflows.
- Confirmed the worker accepts `workflow.execute` jobs with payload `{ workflow_run_id }` and currently executes only `event.emit` and `approval.request` steps.
- Confirmed `business_events` has organisation-scoped event idempotency and `job_queue` has organisation-scoped job idempotency plus active-run job protection.
- Confirmed `workflow_runs` has no unique workflow/event constraint; a partial unique index is required to guarantee one run per organisation/workflow/event.
- Drafted `docs/STAGE_5_1_EVENT_DISPATCH_SPEC.md` defining the narrow `lead.created` vertical slice, event payload allowlist, trigger contract, transactional dispatch design, security gates and ten acceptance tests.

**No production database changes, migrations, Edge Function deployments or synthetic business records were created.** The spec is an implementation contract, not deployed functionality. Stage 5.1 remains in progress. Next: inspect the exact live RLS policies and current schema function ownership/privileges for leads, business_events, workflow_runs and job_queue, then prepare a reviewed migration and isolated test plan.


### Stage 5.1 security inspection — 2026-12-19

Read the exact live RLS policies and table grants for leads, business_events, workflow_definitions, workflow_runs and job_queue.

- Lead inserts are organisation-member scoped.
- Business-event inserts are currently allowed to authenticated organisation members when actor_user_id is NULL or equals auth.uid(); this means a client can publish arbitrary event types unless the write path is further restricted.
- Workflow-run inserts are currently organisation-member scoped.
- Queue inserts are currently organisation-member scoped and require a queued, unattempted, unlocked initial state. This still allows a client to enqueue arbitrary permitted job types/payloads.
- Authenticated has broad table-level mutation grants on workflow_definitions, workflow_runs and job_queue. Some operations are blocked by missing RLS policies, but direct write access to internal execution tables is not an acceptable final security boundary.
- The existing worker uses service_role and can retain server-side access while authenticated direct writes are restricted.

**New release blocker:** Stage 5.1 must include privilege hardening so browser clients cannot forge trusted domain events, create workflow runs, or enqueue jobs directly. The implementation must provide a narrow authenticated lead-creation path and trusted event/dispatch path, with tenant checks and fixed search_path wherever elevated privileges are needed. Updated `docs/STAGE_5_1_EVENT_DISPATCH_SPEC.md` with these findings and gates.

No database changes were made. This was a read-only security inspection.


## 16. Stage 5.1 migration draft — 2026-12-19

Created `supabase/migrations/20261219190000_stage5_trusted_lead_event_dispatch.sql` on the recovery branch. This is a draft only and is explicitly marked not to apply to production before isolated replay and review.

The draft implements:
- A partial unique index enforcing one workflow run per organisation/workflow/trigger event.
- A SECURITY DEFINER lead-insert trigger function with empty search_path and an allowlisted `lead.created` payload.
- A SECURITY DEFINER event dispatcher with empty search_path, tenant matching derived from the event row, and enabled `trigger_type='event'` workflow matching via `definition.trigger.event_type`.
- Durable `workflow.execute` job insertion with deterministic organisation-scoped idempotency keys.
- Revocation of authenticated direct table privileges on business_events, workflow_definitions, workflow_runs and job_queue, while retaining SELECT under existing RLS policies.
- Trigger-only function execution privileges revoked from PUBLIC/anon/authenticated.

Important: this migration has **not** been executed against Supabase. It has not been parser-validated or replay-tested. Before deployment, validate existing duplicate run data, confirm function ownership/privilege semantics, test authenticated lead insertion and rollback behavior, verify service_role worker operation after privilege changes, and ensure the app has a supported secure workflow-definition write path before enabling event-triggered workflows. The current UI still does not create leads, so frontend integration remains a separate required step.

No production database objects or data were changed. Stage 5.1 remains in progress.


## 17. Stage 5.1 zero-cost preflight verification — 2026-12-19

Performed additional read-only checks against the active Meridian project after re-reading the committed Stage 5.1 migration draft.

### Verified against live PostgreSQL

- Project remains `ACTIVE_HEALTHY`; PostgreSQL 17.12.
- The required target columns exist in `leads`, `business_events`, `workflow_definitions`, `workflow_runs` and `job_queue`.
- The draft's event idempotency target exists: `business_events(organization_id, idempotency_key)` is unique.
- The draft's queue idempotency target exists: `job_queue(organization_id, idempotency_key)` is unique.
- Existing active workflow-run queue protection exists on `job_queue` for `workflow.execute` jobs.
- No duplicate non-null `(organization_id, workflow_id, trigger_event_id)` groups currently exist in `workflow_runs`; the proposed partial unique index has no current data conflict.
- Neither proposed trigger nor the proposed workflow/event unique index exists in production. The migration remains unapplied.
- Existing lead INSERT RLS policy is organisation-member scoped.
- Existing enabled workflow definitions are both `trigger_type='manual'`; neither has an event trigger contract configured.
- Existing worker claim function remains SECURITY DEFINER, owned by postgres, with an empty search_path.

### Important remaining validation

- The SQL has still not been parsed or replayed in an isolated PostgreSQL database. This environment has no local PostgreSQL parser/server available, and creating a Supabase validation branch incurs compute cost that has not been approved.
- The workflow dispatcher must be tested with an actual event-triggered workflow definition; current smoke workflows cannot exercise that path.
- The migration revokes authenticated mutation privileges on workflow definitions as well as internal event/run/queue tables. This is intentional security hardening, but any future workflow editor must write through a separately secured server-side operation. Do not enable workflow editing until that path exists.
- Verify trigger-function ownership, execution under authenticated lead insertion, transaction rollback, tenant isolation and worker compatibility in an isolated test before applying.
- The frontend still has no lead creation flow, so the end-to-end vertical slice cannot yet be exercised from the UI.
- Do not use production inserts as a substitute for isolated tests.

### Current disposition

**Preflight:** schema/constraint compatibility checks passed for the inspected objects; no duplicate-run conflict found.  
**SQL parser/replay:** not tested.  
**Migration:** committed draft only; not deployed.  
**Production:** unchanged.  
**Next:** obtain a no-cost isolated PostgreSQL validation route or explicit approval for a temporary paid Supabase branch; then fix any replay/test failures before considering production deployment. After database behavior is proven, implement the secure lead-creation path and verify the full lead → event → workflow run → queue → worker execution journey.



## 18. Stage 5.1 isolated PostgreSQL test harness — 2026-12-19

Added a disposable PostgreSQL 17 integration harness on the recovery branch:

- `supabase/tests/stage5_1_fixture.sql` creates a synthetic minimal Supabase-compatible schema, roles, auth.uid() stub, lead-insert RLS policy and internal workflow tables.
- `supabase/tests/stage5_1_assertions.sql` verifies the migration's lead → trusted event → tenant-matched workflow run → durable queue job path, duplicate idempotency behavior, authenticated write revocations, retained authenticated read access, service_role queue write access, and trigger-function SECURITY DEFINER ownership/search_path.
- `.github/workflows/stage5-1-postgres.yml` runs the migration and assertions against a disposable PostgreSQL 17 service on pushes to this recovery branch. It does not connect to Supabase production.

### Execution status at log update

- Harness files committed on `recovery/schema-baseline-reconstruction`.
- GitHub Actions run ID: `50530345522`.
- Run was queued/in progress; SQL test result not yet available at the time of this log update.
- No Supabase development branch created; no recurring branch compute cost.
- No production SQL, data, settings or Edge Functions changed.

### Additional worker contract gap confirmed

The deployed `process-jobs` worker currently fetches the live workflow definition by `workflow_id` at execution time. The event dispatcher stores `workflow_version` in the run's `input_snapshot`, but the current worker does not execute from a frozen definition snapshot. Therefore editing a workflow while a run is queued could change what that run executes. Workflow-definition editing/versioning must remain disabled until immutable execution snapshots are implemented and tested.

The worker currently supports `event.emit` and `approval.request` actions only. Task creation is not yet implemented; it belongs to the later action-registry milestone and is not claimed by this Stage 5.1 harness.

**Current disposition:** isolated migration test harness committed; execution pending. Production remains unchanged. Do not apply the migration until the harness passes and remaining Supabase-specific permission/trigger behavior is reviewed.


### Stage 5.1 test result and recursion guard refinement — 2026-12-19

The first isolated PostgreSQL 17 integration run completed successfully:

- GitHub Actions run `50530345522` — conclusion: `success`.
- Log output ended with `STAGE_5_1_TESTS_PASSED`.
- The exact committed migration parsed and executed against the disposable PostgreSQL fixture, and the end-to-end lead → event → matching workflow run → queue job assertions passed.

A further safety review identified a workflow recursion risk: a workflow could emit an event whose type matches its own trigger and cause another run. Refined the design:

- The dispatcher now ignores events containing the reserved `_meridian_workflow_origin` payload marker.
- The worker source now adds that marker to events emitted by workflow steps, including workflow-run and step identifiers.
- Added a PostgreSQL assertion that a workflow-origin event does not create another run or queue job.

The refined migration and assertion suite have been committed. GitHub Actions runs `50530474826` and `50530479064` were still in progress at the time of this update; the recursion-guard test is therefore **pending**, not yet passed.

The worker source change is committed only. The deployed Edge Function remains version 6 with its previous source; no worker deployment was performed.

**Deployment gate remains closed:** the first synthetic PostgreSQL run passed, but the revised recursion-guard run is pending and the fixture is not the full Supabase production schema. No migration has been applied to the live Meridian database. No production data, settings, or functions have been changed.


### Recursion-guard test correction — 2026-12-19

The second recursion-guard CI run (50530479064) reached and successfully executed the migration, including creation of both trigger functions and triggers. The new assertion block then failed because its PL/pgSQL dollar-quote delimiter was written as `do $` / `$` rather than `do $$` / `$$;`. This was a test-script syntax defect, not a migration execution failure.

Corrected `supabase/tests/stage5_1_assertions.sql` and committed as `e8075a71bb8caa48a8557aa29692f1cfaae8359c`. A fresh PostgreSQL 17 CI run (50530716351) has started; the corrected assertion result is pending.

**Disposition:** migration replay succeeds on the synthetic fixture; full assertion suite is awaiting rerun. Production remains unchanged. Do not apply the migration or deploy the worker until the rerun passes and Supabase-specific behavior is reviewed.


## 19. Stage 5.1 recursion guard validated; Demand lead capture implemented — 2026-12-19

### PostgreSQL integration result

- Corrected GitHub Actions run `50530716351` completed with conclusion **success**.
- Job log explicitly returned `STAGE_5_1_TESTS_PASSED` after creating the fixture, applying the migration and executing all assertions.
- Assertions cover lead insert → trusted `lead.created` event → same-tenant matching workflow run → durable queue job; tenant exclusion; duplicate event/run/job idempotency; authenticated write revocations; retained read privileges; service_role queue insert; trigger SECURITY DEFINER ownership and empty search_path; and suppression of workflow-origin recursive dispatch.
- This validates PostgreSQL syntax and behavior against the synthetic PostgreSQL 17 fixture only. It does not certify the full Supabase managed environment or the live migration.

### Demand module implementation

- Added a Demand page with lead list, total/new/source summary metrics, and lead capture form.
- Lead capture records full name, email, phone, source, notes, owner and creator against the active organization.
- Lead list reads the same organization-scoped records and displays source, status and creation date.
- Rechecked live lead table columns and confirmed the existing authenticated INSERT and SELECT policies are organization-member scoped.
- No test lead was inserted into production. No production database objects changed.

### Build validation

- Updated frontend CI to run on `recovery/schema-baseline-reconstruction` as well as `main`.
- Frontend CI result is pending after the UI commit and workflow trigger update.

### Deployment status

- Demand UI is committed on the recovery branch only; not deployed.
- Stage 5.1 migration is still not applied to Supabase production.
- Worker recursion-marker change is committed only; deployed worker remains unchanged.
- The live lead insert can publish `lead.created` only after the migration is applied. Until then, this UI records leads but does not initiate workflow dispatch.

**Next gate:** complete frontend typecheck/build, then perform Supabase-specific migration review and decide on a safe production deployment window. No paid validation branch has been created.


### Frontend build result — 2026-12-19

- Frontend CI run `50530965500` completed successfully.
- `npm run build` passed TypeScript strict checking and Vite production build for the Demand lead-capture changes.
- Build output: 21 modules transformed; production bundle generated successfully.
- This is a build validation only. The branch has not been deployed, and no live lead was created.


## 20. Immutable workflow execution snapshots — 2026-12-19

### Implementation

- Updated the Stage 5.1 dispatcher to copy the complete matched `workflow_definitions.definition` JSON and its version into each new run's `workflow_runs.input_snapshot`.
- Updated `process-jobs` to load `input_snapshot` and execute the captured definition. It no longer reads the mutable `workflow_definitions` row when processing a queued run.
- Kept mutable execution progress in `output_snapshot`, separate from the immutable input/definition snapshot. This preserves the worker's existing completed-step and approval-resume state model.
- Read-only live queue check found zero active workflow runs and zero active workflow execute/resume jobs at the time of this change; no existing in-flight jobs require legacy fallback behavior.
- Updated `docs/STAGE_5_1_EVENT_DISPATCH_SPEC.md` to make immutable definition capture the execution contract.

### Added validation

- Added SQL assertions proving the original workflow definition is captured and remains unchanged in the run snapshot after the mutable workflow row is edited.
- Added a worker source-contract test ensuring the worker reads `workflow_version` and `workflow_definition` from `input_snapshot`, does not query `workflow_definitions`, and preserves the recursion marker.
- Extended the PostgreSQL CI workflow to run the worker contract test and `deno check` on the worker source.

### Test status

- Previous stable migration suite run `50530716351` passed before immutable snapshots were added.
- First snapshot-suite run `50531229497` applied the revised migration successfully but failed in the added SQL assertion block because a dollar-quote delimiter was malformed. This is a test-script failure; it does not establish failure of the migration's snapshot behavior.
- Corrected the assertion block to use explicit `$main$`, `$snapshot$`, and `$priv$` delimiters. Fresh validation run `50531341425` is queued; worker source-contract and Deno checks are included after the SQL assertions.
- Frontend CI run `50531229541` passed after the Demand module implementation. A newer frontend run `50531341463` is also running against the latest branch head.

**Deployment remains blocked:** no production migration applied and no Edge Function deployed. Workflow editing remains disabled until the new snapshot tests, worker type-check and approval/resume behavior are validated.


### Immutable snapshot validation result — 2026-12-19

- PostgreSQL run `50531341425` completed with conclusion **success**.
- SQL migration replay passed with the expanded test proving the run captures the matching `workflow_definition` and `workflow_version`, and that later edits to the mutable workflow row do not change the queued run's snapshot.
- Worker contract test passed all five checks: input snapshot selected, version read from input snapshot, definition read from input snapshot, no mutable workflow-definition query, recursion marker retained.
- `deno check supabase/functions/process-jobs/index.ts` completed successfully as part of the same job.
- The SQL snapshot assertions were made NULL-safe with `IS DISTINCT FROM`, so a missing snapshot fails rather than silently passing.
- Frontend CI run `50531341463` also completed successfully after the Demand module and current branch changes.

**Current verified state:** synthetic PostgreSQL migration replay, immutable snapshot SQL assertions, worker source-contract checks, Deno worker type-check, and frontend production build all pass. The worker and migration remain branch commits only. Supabase production remains unchanged; no deployment or production test data has been created.


## 21. Stage 5.1 production rollout and live worker smoke test — 2026-12-19

### Production deployment

- Applied `20261219190000_stage5_trusted_lead_event_dispatch.sql` to Supabase project `csprkdsiqbgvcuuiezsb` using the migration operation. Result: success.
- Deployed `supabase/functions/process-jobs/index.ts` to the same project as Edge Function `process-jobs` version **7**. Preserved the existing `verify_jwt=false` setting because the function authenticates requests internally using `verify_worker_token` and the existing cron token header.
- Post-deploy verification confirms both INSERT triggers are enabled, both trigger functions are SECURITY DEFINER with empty `search_path`, the partial unique workflow/event index exists, and authenticated grants on `business_events`, `workflow_definitions`, `workflow_runs`, and `job_queue` are SELECT-only.
- Existing cron schedule `meridian-process-jobs` remains active every minute. Edge logs show successful HTTP 200 invocations of deployed version 7.

### Production transactional verification

- Ran a rollback-only production transaction inserting a temporary lead. The trigger created exactly one `lead.created` event with matching entity ID, payload lead ID and deterministic idempotency key. The transaction was rolled back.
- Ran a second rollback-only production transaction creating a temporary event-triggered workflow and lead. It verified exactly one matching workflow run, one queued `workflow.execute` job, and a captured immutable workflow definition in `input_snapshot`. The transaction was rolled back.

### Live worker end-to-end smoke test

- Created one temporary production test workflow (`lead.created` → one safe `event.emit` step) and one temporary lead.
- The live minute scheduler invoked Edge Function version 7. The worker claimed the job, executed the snapshotted definition, emitted the marked `internal.worker_smoke_test` event, and completed the queue job.
- Verified: workflow run status `succeeded`, job status `succeeded`, one attempt, one completed step, and exactly one emitted event. This is the first live end-to-end confirmation of lead → event → workflow run → durable queue → deployed worker execution.
- Deleted the temporary workflow, lead, run, queue job, original test event, and emitted smoke-test event. Final verification: zero remaining smoke-test records, zero active workflow runs, and zero active workflow jobs. Audit trail entries remain as expected.

### Current deployment boundary

- **Live:** Stage 5.1 database migration and `process-jobs` Edge Function version 7.
- **Verified:** production lead event trigger, production workflow dispatch, immutable execution snapshot, scheduled worker execution, emitted event recursion marker, queue completion.
- **Not yet deployed:** Demand frontend UI remains committed on `recovery/schema-baseline-reconstruction`; it has passed CI build but has not been merged or published.
- Workflow editing remains disabled pending secure workflow-write API and further approval/resume lifecycle validation. Current worker action registry remains limited to `event.emit` and `approval.request`.


## 22. Stage 5.2 secure workflow-definition API foundation — 2026-12-19

### Architecture alignment

- Confirmed Meridian's primary product direction: the AI conversation is the control plane; business modules expose capabilities that the AI can inspect and invoke through permissioned tools.
- The workflow API is an initial capability boundary for that model. It is not yet connected to a conversational AI tool router, and no autonomous execution claims are made.

### Implementation on recovery branch

- Added `supabase/functions/workflow-definitions/index.ts` with authenticated tenant-scoped workflow listing, creation and optimistic-concurrency updates.
- The function verifies the bearer token against Supabase Auth, resolves the caller's organization membership server-side, and restricts workflow writes to `owner` and `admin` memberships.
- Uses the server-side service-role client only inside the Edge Function; no service-role credential is added to browser code.
- Adds strict workflow shape checks: supported trigger types, event type format, maximum 25 steps, valid step IDs, object payloads, and only currently implemented action types (`event.emit`, `approval.request`).
- Updates require the expected current version and increment the version, preventing silent overwrites. Event-trigger configuration is validated against the merged current/proposed state before persistence.
- Added `supabase/tests/assert_workflow_definitions_api.mjs` to assert the critical authorization, tenant scoping, action allowlist, versioning and validation contracts.

### Deployment and validation boundary

- Source and contract test are committed on `recovery/schema-baseline-reconstruction`; no merge or pull request was created.
- This Edge Function is **not deployed** and has not yet passed a Deno runtime/type check or end-to-end authenticated API test. Do not enable workflow editing in the UI until those checks pass.
- Next: wire the contract test into CI, type-check the function, test owner/admin/member and cross-tenant access cases, then decide whether to deploy this API. Afterward connect the workflow UI and AI tool layer through the same server-side capability contract.


### Initial CI result

- Added the workflow API contract test to the existing branch CI pipeline.
- GitHub Actions run `50532174948` executed the new security-contract step successfully. The frontend typecheck/build step was still running at the time of this log update.
- The source has since also been hardened to reject duplicate workflow step IDs; that latest addition is committed on the same recovery branch and needs a fresh CI run before it is considered validated.


## 23. Stage 5.2 API validation hardening — 2026-12-19

### Schema and authorization review

- Inspected the live `organization_memberships` and `workflow_definitions` schemas. The API's queried columns exist; membership roles are constrained to `owner`, `admin`, `member`, and `viewer`; membership uniqueness is enforced per organization/user.
- Confirmed the API's owner/admin write gate matches the live role constraint. Tenant membership is checked before workflow reads or writes, and workflow queries are scoped by organization ID.
- The workflow API remains an un-deployed Edge Function. No production data, database schema, settings or functions were changed during this review.

### CI improvements committed

- Extended `supabase/tests/assert_workflow_definitions_api.mjs` to assert duplicate workflow step IDs are rejected. Corrected the assertion's regular expression after inspecting the committed source.
- Extended `.github/workflows/ci.yml` to install Deno 2 and run `deno check supabase/functions/workflow-definitions/index.ts` before the frontend build.
- The prior CI run `50532240881` passed the API source-contract test and frontend typecheck/build, but it predates the Deno check and final duplicate-ID assertion correction.
- The new Deno check and updated contract assertion are **pending CI execution**. Do not treat them as passed until a run against the latest commit completes successfully.

### Current Stage 5.2 disposition

- Implemented on the recovery branch: tenant-scoped workflow listing, owner/admin creation and updates, workflow validation, version-based optimistic concurrency, and duplicate step-ID rejection.
- Not yet verified: Deno type-check against the latest source, authenticated API behavior for owner/admin/member/viewer, cross-tenant denial, invalid payload handling, and concurrent update behavior.
- Not deployed; workflow editing must remain unavailable in the product UI.
- Next validation gate: obtain a successful CI run for the latest commits, then add authenticated endpoint tests before considering deployment.


### Stage 5.2 technical CI verification result — 2026-12-19

- Latest branch-head CI run `50532851403` completed with conclusion **success** on commit `1ca16578e0b48b2a3806cde0bcdf008e7023c268`.
- The run executed and passed: workflow API security contract, Deno 2 setup, `deno check supabase/functions/workflow-definitions/index.ts`, and frontend TypeScript/Vite production build.
- This confirms the current API source type-checks under Deno and the repository CI build passes. The source-contract test is not a substitute for live HTTP behavior tests.
- Still unverified: authenticated owner/admin/member/viewer behavior, cross-tenant denial, invalid-request responses, and concurrent version conflict behavior. The function remains undeployed; no production API tests or deployment were performed.
- Next Stage 5.2 step: add isolated runtime tests for the Edge Function request handler and authorization/data-access outcomes without using production customer data.


### Stage 5.2 isolated runtime test harness — 2026-12-19

- Refactored the Edge Function to export an injectable request handler while preserving production startup through `Deno.serve` when the file is the entrypoint. This enables isolated request-level tests without deploying or contacting the production Supabase project.
- Added `supabase/tests/workflow_definitions_runtime_test.ts` with mocked Auth and database clients. Coverage includes owner/admin workflow creation, member/viewer write denial, non-member tenant denial, duplicate step ID rejection before writes, stale-version conflict, and unauthenticated request rejection.
- Added a CI step to run the Deno runtime test suite.
- These tests have been committed but have **not yet passed CI**. Their success is pending the workflow run for the latest branch commit. The harness uses mock clients; it does not replace a later authenticated staging integration test.
- No production deployment or production data mutation was performed.

### Stage 5.2 runtime suite — first CI pass and expanded coverage — 2026-12-19

- Corrected the CI runtime-test invocation to use Deno's runtime execution without re-resolving the repository's Node type references; the separate API type-check remains enabled.
- GitHub Actions run `50533452955` passed the security contract, Deno API type-check, runtime test suite, and frontend TypeScript/Vite build.
- Expanded the isolated runtime suite with successful PATCH/version-increment coverage, missing and malformed event-trigger validation, and an assertion that workflow listing is scoped to the requested organization.
- The expanded tests are committed as `b5bea8aea33c420597838faf918d66b9c0a8217f`; their CI result is pending.
- Tests use mocked Auth/database clients. They provide deterministic request-handler coverage, not a live Supabase authenticated integration test.
- The workflow-definitions Edge Function remains undeployed. No production schema, settings, functions, or business data were changed.

### Stage 5.2 expanded runtime validation and production readiness review — 2026-12-19

- Expanded runtime-test CI run `50533568392` completed successfully. The security contract, Deno API type-check, workflow handler runtime tests, and frontend typecheck/build all passed.
- PostgreSQL integration run `50533568386` also completed successfully, including the existing Stage 5.1 migration fixture, immutable worker snapshot contract, and worker Deno type-check.
- Expanded handler coverage now includes successful workflow PATCH with version increment, missing event trigger rejection, malformed event type rejection, and organization-scoped workflow listing, in addition to the original authorization and conflict cases.
- Read-only production review confirms `organization_memberships` and `workflow_definitions` exist with the expected columns and role constraint; RLS is enabled on both. Workflow definitions have organization-member RLS policies. The API nevertheless uses the service-role client, so its explicit authenticated membership lookup and organization filters remain the critical authorization boundary.
- Production Edge Function inventory currently contains `process-jobs` version 7 only. `workflow-definitions` is not deployed.
- Deployment configuration decision: deploy `workflow-definitions` with gateway JWT verification enabled (`verify_jwt=true`) in addition to its internal Supabase Auth `getUser` verification. Do not copy the worker's `verify_jwt=false` setting; that setting is specific to the worker's separate internal-token authentication model.
- No deployment, schema change, production test user, or production business-data mutation was performed during this readiness review.
- **Gate:** source/CI and schema readiness checks pass; a live authenticated API smoke test remains outstanding. Deploy only after explicit authorization, then validate with a controlled authenticated test identity before connecting/enabling workflow editing in the product UI.

### Stage 5.2 — workflow-definitions production deployment — 2026-12-19

- Following explicit user authorization, deployed `supabase/functions/workflow-definitions/index.ts` to production project `csprkdsiqbgvcuuiezsb`.
- Supabase reports function `workflow-definitions` ACTIVE, version 1, with `verify_jwt=true`. Function ID: `b1a33f51-ea7c-4dde-b1f0-323e96ec5879`; deployed source SHA-256: `50e3a66c1ddaf6933fc8efc5e243cc27ea6943aa34ba4c2157d6fb545f6b6123`.
- Post-deploy function inventory confirms both `workflow-definitions` v1 (JWT verification enabled) and existing `process-jobs` v7 (unchanged, JWT verification disabled for its internal worker-token model).
- Retrieved the deployed function bundle and confirmed the deployed source includes the expected bearer-token Supabase Auth verification, server-side service-role access, membership lookup, role checks, organization filters, input validation, and version-checked updates.
- A log query after deployment returned no invocation records for this function. An external unauthenticated request probe could not be completed through the available connected tools. No authenticated positive smoke test has been performed; it requires a signed-in application session/test identity.
- No production schema or business data was changed by deployment. No workflow definitions were created or modified.
- **Gate:** deployed and configuration-verified; live authenticated behavior remains unverified. Do not mark Stage 5.2 complete or connect workflow editing in the UI until an authenticated owner/admin read/write smoke test and member/viewer denial test pass.

### Stage 5.2 — gated workflow application integration — 2026-12-19

- Added `src/components/WorkflowManager.tsx` with tenant-scoped API calls through the signed-in Supabase client. It supports listing workflows, creating disabled event-triggered workflows, and version-checked enable/disable updates. The UI exposes only the currently supported `event.emit` action and validates the JSON payload as an object.
- Integrated the manager into the existing Workflows navigation route in `src/App.tsx`.
- **Feature gate remains OFF by default:** `VITE_ENABLE_WORKFLOW_UI` must be explicitly set to `true` before the manager renders. Until the live authenticated owner/admin and member/viewer tests pass, the default screen displays the validation gate and workflow editing remains unavailable.
- No frontend deployment, merge, PR, or production business-data mutation was performed.
- CI was triggered for the frontend integration commit; the latest run is pending. The latest small TypeScript import correction was committed after that run started and requires validation against the branch head.
- **Next gate:** complete CI on the latest branch head, then perform live authenticated API verification with a controlled owner/admin identity and a member/viewer identity. Do not turn on `VITE_ENABLE_WORKFLOW_UI` before those checks pass.


### Stage 5.2 — guarded live acceptance test prepared — 2026-12-19

- Confirmed the latest branch-head Frontend CI run `50534065591` completed successfully on commit `fe4bcc3813e8cacee97ca7ef6de1bdb8068313b2`.
- Added `scripts/stage5-2-live-smoke.ts` in commit `edbb49aee99d7250faf3f899c45c29194b2edece`. It exercises the deployed endpoint using separate owner, member, viewer and non-member access tokens; checks owner read/create/update, member read and write denial, viewer write denial, cross-tenant denial, version increment and stale-version conflict.
- Safety: the script refuses to run unless an explicit opt-in environment flag is set. It must target a dedicated test organization. It creates one synthetic workflow and leaves it disabled because the API currently has no delete endpoint. Tokens are read from the local environment and must never be pasted into chat or committed.
- Browser connector access was unavailable in this session, so no signed-in browser session could be used. No production request, workflow creation, frontend deployment, merge or PR was performed.
- **Next:** run the guarded script locally with a dedicated test organization and four test-user tokens. If a dedicated test organization and role-specific test identities do not exist, provision those through the user's normal Supabase/Auth administration workflow before running. Keep `VITE_ENABLE_WORKFLOW_UI` off until the live test output is reviewed and all checks pass.


### Stage 5.2 — live test made runnable and setup documented — 2026-12-19

- Updated `scripts/stage5-2-live-smoke.ts` in commit `a3fdf72915356c21c77b1d2a2396f4f71cb34066` so it signs the four test identities in locally through Supabase Auth. Passwords remain local environment variables; no access tokens need to be copied or shared.
- Updated CI in commit `07fdfc3ec4f4091c4de84b88e987a195dba70dea` to type-check the guarded live acceptance script.
- Added `docs/STAGE5_2_LIVE_ACCEPTANCE_SETUP.md` in commit `d86287c8005ad8155bf506e11d2825d5bfd812d9`. It documents creating four isolated test identities, a dedicated QA organization, assigning member/viewer roles, and running the test from a local Deno 2 terminal.
- The test deliberately creates one synthetic workflow and leaves it disabled; it must target the dedicated QA organization because the API has no delete endpoint.
- No live authenticated requests or production data mutations have been performed. No frontend deployment, merge or PR.
- **Next:** user creates the four test identities and isolated QA organization, assigns member/viewer roles, and runs the documented test. Engineer reviews sanitized PASS/FAIL output. Keep the UI feature flag off until the test passes.


### Stage 5.2 — automated real-auth integration harness — 2026-12-19

- Added a separate GitHub Actions job that starts a disposable local Supabase stack; it does not link to or contact the production Meridian project.
- Added a minimal isolated SQL fixture for the three tables consumed by the workflow-definition API. The fixture deliberately avoids replaying the incomplete production migration history and enables RLS while granting service-role access for the API's server-side client.
- Added an integration runner that creates five temporary local Auth identities, signs each in through real Supabase Auth, assigns owner/admin/member/viewer memberships, and exercises the actual exported Edge Function handler against local Auth and PostgREST.
- Acceptance checks cover owner create/update, admin create, member read and write denial, viewer write denial, non-member denial, stale-version conflict, and invalid-token rejection. Temporary organization, memberships, workflows and Auth users are cleaned up in a finally block.
- The existing mocked request-handler suite remains in place as fast unit coverage. The new job is separate and isolated; no production credentials, identities, data, schema, deployments, merge, or PR are involved.
- **Validation boundary:** this verifies the deployed handler source against a real local Supabase Auth/PostgREST stack. It does not replace a later authenticated request against the production endpoint or prove the hosted deployment's runtime configuration is identical.

### Stage 5.2 — isolated real-auth integration passed — 2026-12-19

- GitHub Actions run [50535955541](https://github.com/ziroq/Meridian-os/actions/runs/50535955541) completed successfully on branch commit `6ca630e2179e67339c41714bd544296524af5930`.
- Both CI jobs passed: the existing build/security/runtime suite and the new isolated Supabase Auth integration job.
- The integration job started a disposable local Supabase stack, applied the minimal workflow API fixture, created five temporary Auth identities, signed them in through real Supabase Auth, and exercised the actual exported workflow-definition request handler against local PostgREST.
- Verified: owner create/update; admin create; member read and write denial; viewer write denial; non-member tenant denial; stale-version conflict; invalid-token rejection. The runner cleaned up its temporary organisation and Auth identities.
- This is real local Auth/PostgREST integration, not a mocked-only test. It is not a live authenticated request against the hosted production Edge Function, and it does not prove hosted runtime configuration or production tenant behaviour.
- No production schema, settings, users, workflows, or business data were changed. No frontend deployment, merge, or PR was performed. `VITE_ENABLE_WORKFLOW_UI` remains OFF.
- **Next gate:** arrange a safe production authenticated acceptance path using dedicated test identities and a dedicated QA organisation, then verify owner/admin read-write and member/viewer/cross-tenant denial against the deployed endpoint. Keep workflow UI gated until that passes.

### Stage 5.2 — guarded production acceptance runner prepared — 2026-12-19

- Added `scripts/stage5-2-production-acceptance.ts`. It provisions five uniquely named temporary Auth users in the hosted Supabase project, assigns owner/admin/member/viewer memberships in a supplied dedicated QA organization, signs in through Supabase Auth, and calls the deployed `workflow-definitions` endpoint.
- The runner checks owner/admin create, owner list/update, member read and write denial, viewer write denial, non-member tenant denial, stale-version conflict, and invalid-token rejection. It cleans up only the workflows it created, its temporary memberships, and its temporary Auth users; it never deletes the QA organization.
- Added manual-only workflow `.github/workflows/stage5-2-production-acceptance.yml`. It requires the exact confirmation string, a QA organization UUID, and three repository Actions secrets: production Supabase URL, anon/publishable key, and service-role key. The service-role key is used only in the protected manual job and is not exposed to browser code.
- Added Deno type-check for the runner to normal CI and documented one-time secret/QA-organization setup and execution in `docs/STAGE5_2_LIVE_ACCEPTANCE_SETUP.md`.
- **Not yet executed:** no production QA organization ID or GitHub Actions secrets have been configured in this session. No production users, memberships, workflows, schema, or settings were changed. No frontend deployment, merge, or PR.
- **Next gate:** configure the dedicated QA organization and the three repository secrets, then manually run the production acceptance workflow on this branch. Keep `VITE_ENABLE_WORKFLOW_UI` OFF until it passes.


### Stage 5.2 — CI green; production QA setup is the remaining gate — 2026-12-20

- GitHub Actions run [50536764544](https://github.com/ziroq/Meridian-os/actions/runs/50536764544) completed successfully. The build job passed all checks, including workflow API security contract, Deno type-checks, runtime tests, production acceptance runner type-check, and frontend typecheck/build. The isolated local Supabase Auth integration job also passed.
- Read-only inspection of production organizations found no workspace named `Meridian QA Sandbox`. An existing `Meridian test` organization has one owner membership and no other members; its name alone is not sufficient evidence that it is reserved for QA.
- Updated `docs/STAGE5_2_LIVE_ACCEPTANCE_SETUP.md` to clarify that the automated production runner creates and cleans up its own temporary identities and memberships. The user does not need to create four test accounts or run the older local script for this route.
- No production data or settings were changed. No production acceptance run, merge, pull request, or frontend deployment occurred.
- **Human prerequisite:** confirm that `Meridian test` is exclusively a QA workspace with no real customer data, or create `Meridian QA Sandbox` in the app. Then add the three repository Actions secrets (`MERIDIAN_SUPABASE_URL`, `MERIDIAN_SUPABASE_ANON_KEY`, `MERIDIAN_SUPABASE_SERVICE_ROLE_KEY`) and provide the QA organization UUID as the manual workflow input. Never share the service-role key in chat.
- **Next engineering gate:** after the human setup is complete, run the manual production acceptance workflow and inspect all PASS results and cleanup. Keep `VITE_ENABLE_WORKFLOW_UI` OFF until it passes.


### Stage 5.2 — production acceptance dispatch workflow visibility diagnosis — 2026-12-20

- Verified that `.github/workflows/stage5-2-production-acceptance.yml` exists on `recovery/schema-baseline-reconstruction` (blob SHA `5df8ee59c8e5f1df32eebe4bd3dcc95238a4634a`).
- Verified that the same path returns GitHub 404 on the repository default branch `main`. The workflow therefore is not present on the default branch and is not available for manual dispatch from the Actions UI.
- This is a branch-placement issue, not a missing workflow file on the recovery branch. GitHub's `workflow_dispatch` requires the workflow definition to exist on the default branch; the run can then target the recovery branch.
- No branch merge, default-branch write, production request, production data mutation, or deployment was performed during this verification.
- **Next gate:** obtain explicit authorization to add this workflow definition to `main` (without merging the rest of the recovery branch), then dispatch it against `recovery/schema-baseline-reconstruction` using the confirmed QA organization and configured repository secrets.


### Stage 5.2 — manual acceptance workflow made dispatchable — 2026-12-20

- Following explicit user authorization, copied only `.github/workflows/stage5-2-production-acceptance.yml` from `recovery/schema-baseline-reconstruction` to `main` in commit `ffa1fa306f01e60636a423614d49bbdb314b4454`.
- Verified the file now exists on both branches and the contents/blob SHA match (`5df8ee59c8e5f1df32eebe4bd3dcc95238a4634a`).
- Verified the workflow is manual-only (`workflow_dispatch`); it has no push or pull-request trigger and contains no deployment command. This change adds a GitHub Actions entrypoint only; it does not change application source, database schema/data, Netlify configuration, or deployed app assets.
- The workflow is now eligible to appear in GitHub Actions. It must be dispatched with the recovery branch selected, the confirmed QA organization UUID, and the exact confirmation phrase. Secrets remain in GitHub Actions and are not readable through the connected GitHub interface.
- No production acceptance run has been started yet. Stage 5.2 remains pending production authenticated acceptance and cleanup verification; workflow UI feature flag remains OFF.


### Stage 5.2 — production acceptance permission fix and retry — 2026-12-20

- First manual production acceptance attempt: run [50591991711](https://github.com/ziroq/Meridian-os/actions/runs/50591991711), attempt 1. The runner failed before provisioning test users because the Supabase `service_role` lacked table privileges on `public.organizations` (PostgreSQL 42501).
- Read-only privilege inspection confirmed `service_role` had no SELECT on `organizations`, no privileges on `organization_memberships`, and only SELECT on `workflow_definitions`.
- Added migration `20261220100000_stage5_2_service_role_scoped_grants.sql` in commit `a210510a32cf45ac7a94a1ef46b3f30a0950bad1`. It grants only SELECT on organizations; SELECT/INSERT/DELETE on memberships; and SELECT/INSERT/UPDATE/DELETE on workflow definitions. The Edge Function still performs explicit user membership and role checks; service-role credentials remain server-side.
- Applied the migration to production successfully. A follow-up privilege query confirmed the exact required privileges are now present.
- Re-ran only the failed GitHub Actions job (attempt 2) for run `50591991711`. At log update time, the retry was queued; final acceptance results and cleanup remain pending.
- No application deployment, frontend feature-flag change, branch merge, or PR was performed. `VITE_ENABLE_WORKFLOW_UI` remains OFF.


### Stage 5.2 — hosted production API acceptance passed — 2026-12-20

- Fixed the production acceptance blocker by applying migration `20261220100000_stage5_2_service_role_scoped_grants.sql`. The service-role grants are limited to the tables/operations needed by the server-side workflow API and its cleanup path; the API continues to authenticate the caller and enforce organization membership/role checks.
- GitHub Actions production acceptance run [50591991711](https://github.com/ziroq/Meridian-os/actions/runs/50591991711), attempt 2, completed **success** against the deployed hosted `workflow-definitions` endpoint and QA organization `Meridian test`.
- All 12 production checks passed: owner list/create/update; admin create; created workflow starts disabled at version 1; member read and member create/update denial; viewer update denial; non-member denial; stale-version conflict; invalid bearer-token rejection.
- Runner output explicitly reported `RESULT: ALL PRODUCTION ACCEPTANCE CHECKS PASSED`.
- Post-run cleanup was independently checked in production: QA organization has exactly its original one owner membership; workflow count is back to its prior baseline of two; no acceptance-test-named workflow remains; `auth.users` contains zero `stage5-2-%@meridian.invalid` temporary users. No cleanup warnings appeared in the job output.
- Branch CI run [50591127939](https://github.com/ziroq/Meridian-os/actions/runs/50591127939) also completed **success**: build/security/API type-check/runtime tests/frontend build all passed, and isolated real-Auth integration passed.
- Stage 5.2 production API authentication/authorization acceptance is now **passed**. This does not yet certify the gated browser workflow UI or complete Stage 5.2 end-to-end UI acceptance. `VITE_ENABLE_WORKFLOW_UI` remains OFF; no frontend deployment, merge, or PR was performed.
- **Next:** validate the gated WorkflowManager against the hosted API through a real signed-in browser session, including `functions.invoke` URL/query handling, owner/admin create and enable/disable, member/viewer read-only behavior, loading/error/empty states. Only after this browser QA passes should the feature flag be considered for a separately authorized frontend deployment. Then continue Stage 5.2 remaining definition-management requirements; do not jump to Stage 5.3 yet.


## 12. Stage 5.2 UI management expansion — 2026-12-20

- Updated `src/components/WorkflowManager.tsx` on branch `recovery/schema-baseline-reconstruction`.
- Added full JSON definition editing, version-checked PATCH updates, duplication through a new POST, and explicit enable/disable controls.
- Editing an existing workflow saves it disabled and increments its version, requiring a deliberate review before re-enabling.
- Create and duplicate operations also save disabled. The server remains responsible for validating the definition, supported step types, role permissions, tenant scope and version.
- Commit: `3a2e9341daeeb5d0e74a0c8ee1fc23451f5cebb5`.
- GitHub CI run `50593256593` was triggered on this commit; build and isolated Auth integration jobs were in progress at log update time. Do not mark this UI change verified until both pass.
- Netlify project `meridianos` currently has two recent production deploys skipped because account credit usage was exceeded. The last published production deploy remains ready, but it does not contain this branch's UI change.
- Attempted to configure `VITE_ENABLE_WORKFLOW_UI=true` for branch deploy context; Netlify returned HTTP 403, so no environment change was made.
- Connected browser access is unavailable in this session. No preview deployment or browser acceptance has occurred. Production feature flag remains unchanged/off; no merge, PR or production deployment was performed.
- Next: confirm GitHub CI; restore Netlify build/deploy capacity or use an available non-production preview route; then perform signed-in browser checks for owner/admin create/edit/duplicate/enable/disable and member/viewer read-only behavior. Only after UI acceptance should Stage 5.2 be closed.


## 13. Stage 5.2 preview preparation — 2026-12-20

- Rechecked GitHub CI for UI expansion commit `3a2e9341daeeb5d0e74a0c8ee1fc23451f5cebb5`: run [50593256593](https://github.com/ziroq/Meridian-os/actions/runs/50593256593) completed **success**. This confirms the existing CI checks passed; it is not browser acceptance.
- Reviewed the current WorkflowManager source and corrected a duplication defect: duplicating a manual workflow now preserves its `trigger_type` instead of forcing it to `event`. The duplicated definition remains disabled pending review.
- Configured Cloudflare Pages preview-only environment variables from the existing Netlify site configuration: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. No service-role key or worker secret was copied.
- Cloudflare Pages project: `meridian-preview` / `5b0203f8-8242-4386-8ec3-da759da75928`, linked to `ziroq/Meridian-os`. Build command `npm run build`, output `dist`. Preview branch allowlist is only `recovery/schema-baseline-reconstruction`; production auto-deployments are disabled. The earlier ad-hoc deployment from `main` remains historical and is not the recovery-branch UI preview.
- The preview environment config is saved, but the recovery-branch preview deployment and signed-in browser acceptance are **not yet verified**. Do not enable `VITE_ENABLE_WORKFLOW_UI` on production or merge the recovery branch.
- Next: verify the new branch commit CI, confirm Cloudflare generated a preview deployment for the recovery branch, then inspect the preview and complete role-based browser acceptance. Stage 5.2 remains open until those checks pass.


## 11. Authentication and Cloudflare Pages repair — 2026-12-20

### Confirmed defects in the deployed frontend/configuration

- The unauthenticated app rendered the account-creation form immediately; there was no public product entry page.
- The authentication component only implemented email/password. There was no Google OAuth action.
- The app did not handle duplicate email signup responses, password-reset requests, or the PASSWORD_RECOVERY session event.
- The current Cloudflare Pages project had the Supabase URL and publishable key configured for Preview, but not Production. The previous canonical production deployment therefore had no Supabase browser configuration.
- The Cloudflare Pages project is meridian-preview and is connected to this repository. Its production branch is main; production auto-deploy remains disabled while changes are tested.

### Implemented in branch fix/auth-public-entry-google-callback

- Added src/Entry.tsx as the public product experience and auth entrypoint, preserving the authenticated App workspace. It shows real product descriptions and no fabricated usage metrics.
- Added a public product overview before authentication; Sign in and Get started open the same in-app authentication dialog in the requested mode.
- Added Google OAuth using the deployed Meridian origin as the callback.
- Kept email/password signup and sign-in; duplicate signup responses with an empty identity list now direct the user to sign in instead of displaying a false check-your-email success message.
- Added password-reset requests and a password-recovery screen for the PASSWORD_RECOVERY event.
- Email confirmation and password-reset requests use window.location.origin as the redirect destination, returning to the Meridian app root.
- Updated hosting configuration copy to Cloudflare Pages.

### Cloudflare Pages changes

- Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in both Preview and Production environment configuration.
- Added this repair branch to the preview branch allowlist.
- Preview deployment b7a9be59 completed build and deploy successfully: https://b7a9be59.meridian-preview-ea9.pages.dev
- Branch alias: https://fix-auth-public-entry-google.meridian-preview-ea9.pages.dev
- Production auto-deploy remains disabled. The canonical production deployment has not been replaced by this preview.

### Review and remaining acceptance work

- Pull request: https://github.com/ziroq/Meridian-os/pull/4 (targets the recovery branch, not main).
- Supabase Auth URL Configuration still needs the official Site URL and allowed redirect URLs set for the Cloudflare Pages domain and preview wildcard.
- Inspect the confirmation and recovery email templates. When using emailRedirectTo, custom templates should use {{ .RedirectTo }} where appropriate rather than hard-coding {{ .SiteURL }}.
- Confirm Google is enabled in Supabase Auth and that the Google OAuth client has the Supabase callback URI configured.
- Test a genuinely new email signup, an existing email signup, password sign-in, Google sign-in, email confirmation callback, password reset, and return-to-workspace behavior.
- Verify email delivery and inbox placement with one controlled new-account test. Duplicate-account requests may intentionally send no new confirmation email.
- No Supabase Auth provider, URL allowlist, SMTP, or email-template settings were changed by this repair.

Do not merge to main or replace production until the Supabase redirect/template/provider checks and browser acceptance tests pass.


## 14. Stage 5.2 workflow UI route — 2026-12-20

- Confirmed the Stage 5.2 production API acceptance suite and CI had passed in the prior verification record; the remaining gate was signed-in browser acceptance of the WorkflowManager.
- Found that `WorkflowManager` was imported by `src/App.tsx` but never rendered when the user selected **Workflows**. The navigation therefore still showed the generic foundation placeholder.
- Connected the Workflows page to `WorkflowManager`, passing the active workspace ID and role. The route is gated by `VITE_ENABLE_WORKFLOW_UI === "true"`.
- Set `VITE_ENABLE_WORKFLOW_UI=true` in Cloudflare Pages **Preview only**. Production feature configuration was not changed; production auto-deployments remain disabled.
- Code commit: `17207206a61253cc6a4faae68e6a738abbcd0c60`.
- Cloudflare started a new preview deployment for this commit. Build/deploy completion and signed-in browser acceptance remain pending.
- Next: confirm the preview deployment succeeds, then test owner/admin create, edit, duplicate, enable/disable; member/viewer read-only access; and loading, empty, success and error states. Keep the feature disabled in Production. Do not close Stage 5.2 or start Stage 5.3 until these checks pass.


### Stage 5.2 — visual workflow builder and consolidated acceptance — 2026-12-20

- Replaced the raw JSON definition textarea in `src/components/WorkflowManager.tsx` with a guided visual builder for workflow name/description, the supported `lead.created` trigger, ordered `event.emit` steps, and `approval.request` steps.
- Added workflow inventory counts, clearer enabled/disabled state, refresh, responsive workflow cards, action removal/type switching, validation, and explicit save-as-disabled behavior.
- Create, edit, duplicate, enable and disable continue to use the authenticated, tenant-scoped `workflow-definitions` API. Edit and toggle operations retain optimistic version checks. Editing saves a new disabled version to prevent an unreviewed definition from executing.
- Only the currently implemented `lead.created` trigger is offered. Other domain events must not be selectable until their publication and dispatch paths are implemented and verified.
- Removed the duplicate Workflows route branch in `src/App.tsx`; the page now has one feature-flagged manager route and one disabled-state fallback.
- Added `supabase/tests/assert_workflow_manager_ui.mjs` and wired it into CI. CI now also runs on pushes to `fix/auth-public-entry-google-callback`.
- The existing hosted production workflow API acceptance remains passed (12 checks), and the live Supabase migration history confirms `stage5_trusted_lead_event_dispatch` and `stage5_2_service_role_scoped_grants` are applied to project `csprkdsiqbgvcuuiezsb`.
- No Production frontend deployment, branch merge, or PR retargeting was performed. The workflow UI remains Preview-only.
- **Remaining Stage 5.2 gate:** run the automated checks on this latest commit, then complete signed-in Preview browser acceptance for owner/admin create/edit/duplicate/enable/disable, member/viewer read-only access, and loading/empty/error/success states. Stage 5.3 remains blocked until those checks pass.


### Stage 5.2 — visual builder Preview deployment and CI verification — 2026-12-20

- Latest implementation commit: `94a2f97221e81a901ccfeb8b4eba9757ee61d642`.
- Cloudflare Pages Preview deployment `b9a77841` completed successfully. The deployment build ran `tsc --noEmit && vite build`, transformed 1,623 modules, and published successfully at https://b9a77841.meridian-preview-ea9.pages.dev.
- GitHub Actions run [50631684355](https://github.com/ziroq/Meridian-os/actions/runs/50631684355): the build job passed, including the new WorkflowManager UI contract test, workflow API security contract, 12 runtime API tests, Deno checks, TypeScript check and Vite production build. The isolated local Supabase Auth integration log reports PASS for owner/admin/member/viewer/non-member and version-conflict checks; final job completion was still pending at the last status read.
- Read-only Cloudflare inspection found `VITE_ENABLE_WORKFLOW_UI=true` in the Production environment configuration. The current `main` branch does not contain the WorkflowManager import/component, and Production auto-deployments remain disabled, so the new Stage 5.2 UI has not been deployed to Production. No Production configuration or deployment was changed. Before any future Production deployment, review and explicitly set the intended flag value.
- **Still open:** authenticated browser acceptance of the new Preview UI. Browser control is not available from this originating chat context, so this final UI check must be performed from the signed-in Preview session. Stage 5.2 remains open until that check passes.


### Stage 5.2 — operational workflow slice implementation — 2026-12-20

- Added additive migration `20261220145740_stage5_2_operational_task_actions_and_approval_decisions`: tenant-scoped `workflow_action_executions`, a transactionally idempotent `create_workflow_task_action` function, and an owner/admin-guarded `decide_workflow_approval` function. The approval function atomically resumes approved runs by enqueueing one idempotent resume job; rejected approvals cancel the waiting run; expired approvals mark the run failed. An automatic expiry sweep now runs at the start of each worker cycle.
- Applied the migration to the connected Supabase project successfully. A second additive migration `20261220150045_stage5_2_include_customer_on_lead_event` was applied so lead-created events carry their existing customer link when present. A third additive migration `20261220150343_stage5_2_expire_pending_approvals` adds the automatic expiry sweep; the worker was redeployed as version 9 to invoke it on each cycle.
- Deployed `process-jobs` Edge Function version 8 with `task.create` support. Task execution records the created task ID and uses the database idempotency key so worker retries do not create duplicate tasks.
- Deployed `workflow-definitions` Edge Function version 2. Its tenant-scoped GET now returns definitions, recent runs, approval requests and recent queue jobs; its owner/admin approval decision route calls the guarded database function.
- Expanded the visual WorkflowManager with task-create configuration, optional lead-owner assignment/customer linking, recent workflow runs and step results, an approval inbox with approve/reject actions, and queue health/failure summaries.
- Added UI/API/worker contract checks to CI. A first Preview build caught an invalid literal newline in the new component state declarations; corrected it before the next build. The first corrected Preview build was still running at the time of this log update.
- Executed a transaction-only QA script against the existing QA workspace to verify repeated task action calls return the same task and approved approvals enqueue a resume job. The script ended with ROLLBACK; no QA task, workflow run, approval or queue job was retained.
- **Not yet closed:** final Preview build and CI completion, signed-in browser acceptance for owner/admin/member/viewer, end-to-end worker execution against a real lead-created event, full worker-level rejection/expiry/tenant-isolation automated tests, and migration-history reconciliation. No Production frontend deployment, branch merge or PR merge was performed.


### Stage 5.2 — Preview build and CI follow-up — 2026-12-20

- Cloudflare Pages Preview deployment `cc0af6a7` completed successfully for frontend commit `43449b3dffca2838c539536e6e230b776679daf2`. Cloudflare build ran `tsc --noEmit && vite build` and published the assets successfully.
- The deployed Preview includes the task-create builder, recent run history, approval inbox/decisions and queue health panel. Preview environment has `VITE_ENABLE_WORKFLOW_UI=true`; Production frontend deployment/configuration remains untouched.
- GitHub Actions build job for commit `49268ea253ab036d5d01f404c410b785a086b6e4` completed successfully, including API security contract, UI contract, worker contract, Deno type-check, runtime API tests, acceptance-script type checks and frontend build. The separate isolated Supabase Auth integration job was still running at the last status check.
- The live Supabase project confirms the action execution table and task/approval/expiry functions exist. Transaction-only QA verified lead-created dispatch to workflow run/job, idempotent task creation, approval approval/resume, rejection/cancellation and expiry/failure. Each QA transaction was rolled back; no test business records remain.
- Edge Function versions verified active: `workflow-definitions` v2 and `process-jobs` v9.
- **Remaining before Stage 5.3:** signed-in browser acceptance of the Preview panel and role permissions; final isolated Auth integration job completion; full migration-baseline reconciliation; and broader worker-level failure/retry/tenant-isolation acceptance. No Production frontend deployment or merge has occurred.


## 2026-12-21 — Workflow feature deferred

- Decision: remove the unfinished Workflows feature from the customer-facing application and stop treating Stage 5.2 as a release blocker.
- Frontend removal: Workflows navigation, route branch, WorkflowManager import and UI component are removed from the active business application.
- CI adjustment: remove frontend workflow-manager/route UI contract checks because that interface is no longer part of the current release.
- Preserved intentionally: existing workflow database tables, migrations, Edge Functions, queue worker and backend tests remain in the repository/Supabase as dormant infrastructure. No destructive database migration or production data deletion was performed.
- Product status: workflow automation is not offered to clients and must not be described as available. Stage 5 is deferred for a future redesign.
- Next active stage: Stage 6 — Demand Engine. Build and verify lead capture, source attribution, qualification/status, assignment and follow-up history before proceeding to Stage 7.
- Release caution: this branch change is not a production release. Verify CI and the Cloudflare preview before any merge or production deployment.


## 2026-12-21 — Stage 6.1 lead capture hardening

### Product and UI boundary
- The signed-in application already contains the **Demand** navigation item and lead-capture form in `src/App.tsx`. Stage 6.1 hardens this existing interface; it does not create a second Demand screen.
- The form captures full name, optional email and phone, source, and notes. New leads are assigned to the signed-in user and start with status `new`.
- The Demand page reads tenant-scoped leads and shows the exact workspace lead total from `workspace_record_counts`. New-lead and source metrics are explicitly labelled as being calculated from the latest 100 displayed leads.

### Frontend hardening committed on `fix/auth-public-entry-google-callback`
- Added client-side validation aligned with database constraints: name 2–160 characters, valid optional email up to 254 characters, phone up to 40 characters, source up to 80 characters and notes up to 4,000 characters.
- Added a synchronous submission lock and a stable per-submission UUID. Lead writes use conflict-safe upsert against the organisation/request key, so retrying after an uncertain response cannot create a second lead.
- Added `try/catch/finally` error recovery so saving state and submission lock are always released.
- Dashboard reads now catch rejected requests, report individual query failures, clear loading state reliably and discard stale responses after a workspace switch. Workspace-specific records are cleared when changing workspaces so previous-tenant data is not left visible while the next workspace loads.

### Database hardening prepared
- Added migration `20261221120000_stage6_1_lead_capture_hardening.sql`.
- Adds `capture_request_id` and a unique organisation/request index for idempotent capture.
- Adds database constraints for lead name, email, phone, source and notes, so browser validation is not the only validation boundary.
- Adds a fixed-search-path SECURITY DEFINER membership helper. Lead inserts are restricted to owner/admin/member roles; creator identity must equal `auth.uid()`, and the initial owner can only be the signed-in user.
- Existing organisation-member SELECT access is preserved, including viewer read access. Lead UPDATE and DELETE are intentionally denied for all browser roles until their lifecycle and ownership contracts are implemented in later Demand milestones.
- **Migration status:** applied successfully to the connected Supabase project as migration version `20261221222749` (`stage6_1_lead_capture_hardening`). No lead records were inserted or changed.

### Automated and live-schema validation
- Added a source-contract test for the Demand route, form wiring, validation, submission lock, idempotency, exact count usage and least-privilege database policies.
- Added a disposable PostgreSQL 17 CI job that applies the migration to a synthetic schema and tests owner/member insert, viewer insert/update/delete denial, cross-tenant read/write denial, creator spoofing denial, field constraints and duplicate request idempotency.
- Latest branch-head GitHub Actions run [50914282730](https://github.com/ziroq/Meridian-os/actions/runs/50914282730) completed successfully. All three jobs passed: frontend/source-contract and TypeScript/Vite build, isolated Supabase Auth integration, and Stage 6.1 PostgreSQL security integration.
- The earlier run [50913902790](https://github.com/ziroq/Meridian-os/actions/runs/50913902790) failed because it used an earlier source-contract revision. The assertion was corrected; latest branch-head run 50914282730 is green.
- Live Supabase verification after migration confirms: `capture_request_id` exists as nullable UUID; the organisation/request unique index exists; all five new input constraints are validated; only the organisation-member SELECT and role-gated INSERT policies remain; `is_org_editor` is SECURITY DEFINER with an empty search_path, executable by authenticated and not anon; lead count remains zero.
- Cloudflare Pages Preview deployment for commit `228b7fddfba69de182b947327a8147510655fed7` completed build and deploy successfully at [https://dd8af3db.meridian-preview-ea9.pages.dev](https://dd8af3db.meridian-preview-ea9.pages.dev). The branch alias is [https://fix-auth-public-entry-google.meridian-preview-ea9.pages.dev](https://fix-auth-public-entry-google.meridian-preview-ea9.pages.dev).
- No Production frontend deployment, branch merge or PR merge was performed.

### Remaining acceptance gate
- Signed-in browser acceptance is still required because the connected browser session is unavailable in this chat. Use the Preview branch, sign in, open **Demand**, and verify a permitted member can create one synthetic lead, the record appears once, the workspace total increments once, and the form returns to its idle state. Then verify a viewer can read the list but cannot submit a lead.
- Do not mark the whole Stage 6 Demand Engine complete until attribution, qualification/status management, assignment and follow-up history are implemented and verified.


## 2026-12-21 — Stage 6 Demand Engine operational implementation

### Product interface and fallback correction
- Added a dedicated signed-in Demand workspace component and wired the Demand navigation route to it. The operational route no longer renders the old foundation-only / planned-capability presentation.
- The workspace reads live tenant-scoped lead records and provides real loading, empty, error and success states. It does not invent lead counts or sample activity.
- Added searchable and filterable lead records, source attribution breakdown, qualification status, workspace-member assignment, follow-up queue and a selected-lead detail view.
- Added append-only contact/response history. The UI explicitly states that logging an interaction does not send email, SMS or another external message.
- Viewer role is read-only; owner/admin/member can capture and manage lead records and append interactions.

### Database and security
- Added migration `20261221230000_stage6_demand_lifecycle_and_activity.sql`.
- Enables role-gated lead lifecycle updates; assignment targets must be members of the same workspace.
- Adds a trigger preventing changes to a lead's tenant or original creator identity.
- Tightens communications history to editor-only inserts with authenticated creator identity; existing member reads remain. Update/delete policies are removed so contact history is append-only.
- Adds server-side length constraints for source detail, interaction subject and interaction body.
- Added PostgreSQL assertions for member lead updates, valid/invalid assignment, immutable creator identity, editor interaction logging, viewer read-only access and cross-tenant isolation.

### Automated validation
- Added `supabase/tests/assert_stage6_demand.mjs` for UI/security source contracts.
- Extended the isolated PostgreSQL 17 CI job to apply the Stage 6 migration after Stage 6.1 and run lifecycle/history assertions.
- Added the `stage6-demand-operational` branch to push CI triggers.
- **Not yet verified:** latest CI run, live migration application, Cloudflare Preview deployment and signed-in browser acceptance. Do not mark Stage 6 released until those checks pass.
- No Production deployment, branch merge or PR merge was performed.


### Preview branch routing correction — 2026-12-21
- Cloudflare Pages inspection showed that the new Stage 6 branch was being skipped with `skip_reason: branch_config`; the project's custom preview allowlist contained only the recovery and auth-repair branches. This explains why a branch with the new operational Demand interface could not produce a current preview.
- Updated the Pages project's `preview_branch_includes` to preserve the two existing branches and include `stage6-demand-operational`.
- Confirmed `production_deployments_enabled=false` and `production_branch=main` remain unchanged. No production deployment settings were enabled.
- A fresh commit is being used to trigger a new Preview build after the allowlist correction.


### Stage 6 validation and live database rollout — 2026-12-21 22:40 UTC
- Applied live migration `stage6_demand_lifecycle_and_activity` to the active Meridian Supabase project; recorded version `20261221223902`.
- Applied live migration `stage6_private_editor_helper`; recorded version `20261221224028`. Moved `is_org_editor(uuid)` out of the exposed `public` schema into `private`; authenticated RLS evaluation retains the required schema usage and function execute grants.
- Verified live lead INSERT/UPDATE policies, tenant-member assignment check, immutable lead identity trigger, append-only communications policies and all three validated text-length constraints.
- Supabase security advisor no longer reports the Stage 6 `is_org_editor` helper as an exposed SECURITY DEFINER RPC. Remaining advisor warnings are pre-existing: Stage 5 `public.decide_approval`, `pg_net` in public, and leaked-password protection disabled. No changes made to those unrelated settings.
- GitHub Actions run `50916685590` / run #290: frontend build and Stage 6 PostgreSQL security integration passed, including the private-helper migration and assertions. Workflow API Auth integration was still running at the time of this log update.
- Cloudflare Pages Preview allowlist now includes this branch. A successful Preview deployment of the operational Demand UI is verified at `https://27f207bf.meridian-preview-ea9.pages.dev`; branch alias: `https://stage6-demand-operational.meridian-preview-ea9.pages.dev`.
- Production remains disabled for automatic deployment. No branch merge or production deployment was performed.
- Remaining acceptance: signed-in browser validation of lead creation, source display, status/assignment/follow-up edits, interaction logging, and viewer read-only behavior. Stage 6 remains implemented but not marked released until this browser acceptance passes.
