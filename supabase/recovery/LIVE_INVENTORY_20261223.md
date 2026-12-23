# Live database inventory — 2026-12-23

Source: project `csprkdsiqbgvcuuiezsb` (Meridian), read through the catalogue.
This is an inventory, not a replayable baseline. It records what exists so the live state can be checked against the repo. A full DDL baseline still needs a schema dump (see "Open items").

## Counts
| Object | Count |
|---|---|
| Public tables (RLS enabled on all) | 25 |
| Public functions | 15 |
| Private functions | 12 |
| RLS policies (public) | 76 |
| Triggers (public) | 46 |
| Indexes (public) | 115 |
| Migration ledger entries | 30 |

## Public tables
approvals, audit_logs, business_events, catalog_items, communications, customers, import_jobs, integration_connections, invoice_items, invoices, job_queue, leads, opportunities, organization_memberships, organizations, payment_allocations, payments, project_milestones, projects, quote_items, quotes, tasks, workflow_action_executions, workflow_definitions, workflow_runs

## Public functions
claim_jobs, complete_job, create_workflow_task_action, create_workspace, decide_approval (EXECUTE revoked from anon, authenticated, public), decide_my_workflow_approval, decide_workflow_approval, dispatch_business_event_to_workflows, expire_workflow_approvals, fail_job, is_org_member, publish_lead_created_event, verify_worker_token, workspace_cash_summary, workspace_record_counts

## Private functions (schema `private`)
has_org_role, is_org_editor, on_approval_decided, on_customer_created, on_invoice_status_changed, on_lead_status_changed, on_payment_recorded, on_task_completed, prevent_lead_identity_change, publish_domain_event, set_updated_at, write_audit_log

## Migration ledger, by repo file
Live entries not yet in Git are listed in the table below. They are the Stage 1 to 5 foundation (15 entries) plus the Stage 5 work applied this sprint.

| Live version | Name | In repo? |
|---|---|---|
| 20261218062058 | meridian_platform_foundation_stages_1_to_5 | No |
| 20261218062117 | fix_tenant_creation_optional_fks_and_audit | No |
| 20261218062139 | complete_shared_customer_delivery_workflow_model | No |
| 20261218062355 | add_rls_scoped_dashboard_summaries | No |
| 20261218062434 | index_foreign_key_access_paths | No |
| 20261219101931 | fix_audit_log_organization_scope | Name match only (version differs) |
| 20261219103448 | atomic_workspace_creation | Name match only (version differs) |
| 20261219103553 | use_invoker_for_workspace_creation | No |
| 20261219180123 | stage5_durable_job_worker_primitives | No |
| 20261219180208 | schedule_stage5_job_worker | No |
| 20261219180311 | fix_stage5_worker_queue_functions | No |
| 20261219180819 | stage5_workflow_run_job_idempotency | No |
| 20261219180919 | grant_stage5_worker_workflow_access | No |
| 20261219180941 | grant_stage5_worker_event_access | No |
| 20261219181031 | clear_job_error_on_success | No |
| 20261219181307 | stage5_approval_gates_and_resume | No |
| 20261219182757 | fix_organization_update_membership_policy | No |
| 20261222000000 | stage5_write_integrity_and_role_policies | Yes |
| 20261222000100 | stage5_revoke_public_decide_approval | Yes |
| 20261222000200 | stage5_user_workflow_approval_decisions | Yes |
| 20261222000300 | stage5_restore_workflow_definition_write_grants | Yes |
| (applied) | stage5_domain_event_triggers | No — add |

## Open items
1. **Full baseline.** The 15 original Stage 1 to 5 migrations have no source in Git. Recovering them needs a schema dump from the Supabase CLI (`supabase db dump --linked`), run on a machine with the CLI installed. The dump should be committed as `supabase/migrations/00000000000000_baseline_live_dump.sql`, with a note that the historical ledger is kept separately.
2. **Domain event triggers.** The migration applied this sprint is not yet in Git. It should be recorded as `20261223000000_stage5_domain_event_triggers.sql`.
3. **Leaked-password protection.** Off. Turn it on in the Supabase dashboard (Authentication settings).
4. **Extension placement.** `pg_net` sits in the public schema. Moving it needs a check that the scheduled worker doesn't reference its current schema.
5. **Legacy function.** `decide_approval` still exists, with its execute permission revoked. It can be dropped once the team confirms nothing uses it.
