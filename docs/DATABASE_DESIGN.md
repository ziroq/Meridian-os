# Database Design — Logical Model
This is the intended model, not an applied database migration. Review exact columns, indexes, constraints and policies before implementation.

## Tenancy and identity
organisations, organisation_members, user_profiles, invitations, roles/permission assignments.

## Shared customer and sales
companies, contacts, customers/parties, acquisition_sources, campaigns, leads, opportunities, pipeline_stages, conversations, activities, appointments, proposals, contracts, orders.

## Operations
service_templates, projects, project_members, tasks, milestones, deliverables, approvals, change_requests, work_logs.

## Cash
quotes, invoices, invoice_items, payment_records, payment_events, collection_cases, disputes, recurring_billing_records, reconciliation_records.

## Execution and integrations
domain_events, workflow_definitions, workflow_versions, workflow_runs, workflow_steps, jobs, job_attempts, integration_connections, integration_sync_states, webhook_events, notifications, audit_logs, usage_records, plans, subscriptions, entitlements.

## Integrity rules
- UUID primary keys; organisation_id on every tenant-owned row.
- Foreign keys, constraints and tenant-scoped indexes.
- created_at/updated_at; explicit constrained statuses.
- Idempotency keys for external events and consequential actions.
- Numeric/decimal for money, never floating point; always store currency code.
- UTC timestamps; render in organisation timezone.
- Preserve source/provenance and audit history.
- Define deletion, retention and merge rules.

## Financial definitions
MRR is normalised active recurring value excluding one-time fees; ARR = MRR x 12. Invoice value, cash received, recognised revenue, processor payout and bank settlement are distinct. Forecasts disclose assumptions.

## Migration discipline
All schema changes are version-controlled SQL migrations. Test RLS and cross-tenant access after every change. No unreviewed destructive production migration. Never store card numbers or CVV.
