# Meridian Database Foundation

Supabase project: Meridian / `csprkdsiqbgvcuuiezsb` (eu-west-1). The project was verified ACTIVE_HEALTHY on 2026-12-19. Never substitute the similarly named project in the other connected Supabase account.

## Tenant and access tables
- `organizations`: tenant profile, locale, timezone and default currency.
- `organization_memberships`: user-to-tenant membership and role (owner, admin, member, viewer).

## Shared customer-to-cash entities
- Demand: `leads`.
- Revenue: `customers`, `opportunities`, `catalog_items`, `quotes`, `quote_items`, `communications`.
- Delivery: `projects`, `project_milestones`, `tasks`.
- Cash: `invoices`, `invoice_items`, `payments`, `payment_allocations`.
- Execution and intelligence: `business_events`, `workflow_definitions`, `workflow_runs`, `approvals`, `job_queue`, `integration_connections`, `import_jobs`, `audit_logs`.

## Relationship rules
Every tenant-owned row has organization_id. Foreign keys between tenant-owned entities include both organization_id and the referenced entity ID. Optional relationships use column-scoped SET NULL so deleting an optional parent never nulls organization_id. Monetary values use numeric(18,2) and a three-letter ISO-style currency code; do not sum across currencies without conversion evidence.

## RLS and audit
RLS is enabled on the inspected public tables. Tenant tables use organisation-membership checks. This is a schema observation, not a substitute for two-user/two-tenant penetration-style acceptance tests.

Business events and audit logs are append-only from authenticated clients. Audit triggers write row-change history into `audit_logs`. **Audit rows are not domain events:** the inspected customer/invoice UI writes business records directly and has not yet been verified to publish corresponding business events.

Dashboard aggregation functions `workspace_record_counts` and `workspace_cash_summary` execute as the caller and are intended to be tenant-scoped by RLS.

## Stage 5 execution infrastructure
The live project contains `business_events`, `workflow_definitions`, `workflow_runs`, `job_queue` and `approvals`.

The deployed `process-jobs` Edge Function is ACTIVE at version 6. It claims jobs using `claim_jobs`, completes/fails them through `complete_job` / `fail_job`, and supports `system.health_check`, `workflow.execute` and `workflow.resume`. Workflow step types currently implemented are `event.emit` and `approval.request`. A cron job named `meridian-process-jobs` is active every minute. This is scheduled polling, not instantaneous event-driven processing.

Automatic domain-event publication and event-to-workflow dispatch remain unfinished. See [PROGRESS_LOG.md](PROGRESS_LOG.md).

## Migration history and reproducibility warning
The live database reported 17 applied migrations on 2026-12-19, ending with `20261219182757_fix_organization_update_membership_policy`.

The Git repository currently contains only two SQL migration files:
- `20261219000000_fix_audit_log_organization_scope.sql`
- `20261219000001_atomic_workspace_creation.sql`

Therefore the checked-in SQL directory is **not a complete reproducible baseline** for the live database. Do not assume a clean environment can be rebuilt from the two committed files. Before the next schema change, use the current Supabase CLI workflow to pull/reconcile the authoritative remote schema and migration history, review the output and commit a complete, safe baseline. Do not invent migration versions or blindly replay migrations against the active project.

Never put database passwords, service-role keys or worker tokens in this repository.
