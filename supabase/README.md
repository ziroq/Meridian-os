# Supabase project operations

The active Meridian Supabase project is csprkdsiqbgvcuuiezsb in the Meridian organisation. Do not use the duplicate Meridian project under the Ziroq organisation.

The remote database records eight original foundation migrations and nine Stage 5 migrations. The original eight foundation migration SQL files were not present in the repository when this work resumed. Do not claim a clean database can be recreated from this repository until that baseline is restored and reconciled.

Tracked Stage 5 migrations:
- 20261219180000_stage5_durable_job_worker_primitives.sql
- 20261219181000_schedule_stage5_job_worker.sql
- 20261219182000_fix_stage5_worker_queue_functions.sql
- 20261219183000_stage5_workflow_run_job_idempotency.sql
- 20261219184000_grant_stage5_worker_workflow_access.sql
- 20261219184500_grant_stage5_worker_event_access.sql
- 20261219185000_clear_job_error_on_success.sql
- 20261219190000_stage5_approval_gates_and_resume.sql
- 20261219200000_fix_organization_update_membership_policy.sql

The process-jobs Edge Function is tracked at supabase/functions/process-jobs/index.ts and deployed to the active project. It uses the server-side service-role environment variable and a separate worker token stored in Supabase Vault. Never place either secret in GitHub or browser code.

Before the next schema change:
1. Restore/reconstruct the original eight migration source files from the remote schema and recorded migration history; do not fabricate their SQL from table names.
2. Verify migration history with the current Supabase CLI workflow before creating a clean-environment replay.
3. Review and commit every future schema change as a versioned SQL migration.
4. Run Supabase security and performance advisors after each schema change.

Do not put database passwords or service-role/secret keys in this repository.
