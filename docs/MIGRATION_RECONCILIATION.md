# Supabase migration reconciliation

**Audit date:** 2026-12-20  
**Project:** Meridian Supabase project  
**Branch:** `fix/auth-public-entry-google-callback`

## Verified live migration history

The connected Supabase project reported these applied versions:

| Version | Applied migration |
|---|---|
| 20261218062058 | meridian_platform_foundation_stages_1_to_5 |
| 20261218062117 | fix_tenant_creation_optional_fks_and_audit |
| 20261218062139 | complete_shared_customer_delivery_workflow_model |
| 20261218062355 | add_rls_scoped_dashboard_summaries |
| 20261218062434 | index_foreign_key_access_paths |
| 20261219101931 | fix_audit_log_organization_scope |
| 20261219103448 | atomic_workspace_creation |
| 20261219103553 | use_invoker_for_workspace_creation |
| 20261219180123 | stage5_durable_job_worker_primitives |
| 20261219180208 | schedule_stage5_job_worker |
| 20261219180311 | fix_stage5_worker_queue_functions |
| 20261219180819 | stage5_workflow_run_job_idempotency |
| 20261219180919 | grant_stage5_worker_workflow_access |
| 20261219180941 | grant_stage5_worker_event_access |
| 20261219181031 | clear_job_error_on_success |
| 20261219181307 | stage5_approval_gates_and_resume |
| 20261219182757 | fix_organization_update_membership_policy |
| 20261219194546 | stage5_trusted_lead_event_dispatch |
| 20261220063759 | stage5_2_service_role_scoped_grants |
| 20261220145740 | stage5_2_operational_actions_and_approval_decisions |
| 20261220150045 | stage5_2_include_customer_on_lead_event |
| 20261220150343 | stage5_2_expire_pending_approvals |

## Repository state

The branch migration directory contained four older migration files at the start of this work. Two new additive Stage 5.2 migrations have now been committed, bringing the checked-in directory to seven migration files. Several checked-in migration filenames/timestamps also differ from their live history version names. The original foundation and worker migrations are not all represented as replayable files on this branch.

## Why no synthetic baseline was applied

A migration-history row is not proof that its SQL source is available or that a reconstructed script exactly reproduces the live schema. Inserting fabricated history rows or generating a partial baseline from table names alone could create a clean-install database that silently differs from the deployed project.

The two new Stage 5.2 migrations were applied additively and recorded in this repository. They do not attempt to rewrite the earlier migration history.

## Required reconciliation work

1. Recover the exact original SQL for all missing applied migrations from the authoritative source/backup or a verified schema export.
2. Compare the recovered SQL with the live schema: tables, columns, constraints, indexes, RLS policies, grants, triggers, functions, extensions and scheduled jobs.
3. Build a clean disposable Supabase database and replay the full ordered migration set.
4. Compare the disposable schema against the live schema and run the Stage 5 workflow test suite.
5. Only then mark the baseline replayable. Do not fake migration-history rows or apply a reconstructed baseline to the live project.

**Status:** open. This is a repository reproducibility issue, not a reason to roll back the additive Stage 5.2 runtime migrations.
