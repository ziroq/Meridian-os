# Meridian Database Foundation

Supabase project: Meridian / `csprkdsiqbgvcuuiezsb` (eu-west-1). Never substitute the similarly named project in the other connected Supabase account.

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

## RLS
RLS is enabled on every public table. Tenant tables use public.is_org_member(organization_id). Organization creation is restricted to the authenticated creator; the creator can read their just-created organisation to establish the initial owner membership. Membership rows are initially readable by their own user. The initial policy does not permit self-assignment of admin/owner to other users or arbitrary invitations.

Business events and audit logs are append-only from authenticated clients. Audit logs are inserted by a private database trigger function; authenticated clients have read access but no direct insert/update/delete grants. The private schema is not exposed to the Data API.

## Data integrity
Constraints validate statuses, currencies, non-negative amounts, due dates and quantity. Unique keys prevent duplicate invoice/quote numbers within a tenant and duplicate idempotency keys. Updated-at triggers maintain timestamps. Indexes support common organisation-scoped lists and workflow queue scans.

Dashboard aggregation functions `workspace_record_counts` and `workspace_cash_summary` execute as the caller and are tenant-scoped by RLS. They avoid calculating cash totals from a truncated client-side invoice list.

## Operational notes
Five remote migrations were applied on 2026-12-18:
- `20261218062058_meridian_platform_foundation_stages_1_to_5`
- `20261218062117_fix_tenant_creation_optional_fks_and_audit`
- `20261218062139_complete_shared_customer_delivery_workflow_model`
- `20261218062355_add_rls_scoped_dashboard_summaries`
- `20261218062434_index_foreign_key_access_paths`

The hosted migration history is authoritative for the currently applied schema. Before further schema changes, pull the remote schema into a local Supabase project using the current Supabase CLI workflow, review the resulting migration files, and commit them. Do not invent migration versions or assume a dashboard-created schema is represented in Git.
