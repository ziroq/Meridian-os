# Supabase project operations

The active Meridian Supabase project is `csprkdsiqbgvcuuiezsb` in the Meridian organisation (connection named `xxr`). Do not use the duplicate Meridian project under the Ziroq organisation.

## Current verified deployment

- Project status was ACTIVE_HEALTHY on 2026-12-19.
- `process-jobs` Edge Function is ACTIVE at version 6.
- Scheduled job `meridian-process-jobs` is active every minute.
- Worker job handlers: `system.health_check`, `workflow.execute`, `workflow.resume`.
- Workflow step handlers currently supported: `event.emit`, `approval.request`.
- Automatic business-event publication and event-to-workflow dispatch from ordinary business operations are not yet verified.

## Migration history warning

The live project reported 17 applied migrations on 2026-12-19. The repository currently contains only two SQL migration files under `supabase/migrations/`. The repository is not yet a complete reproducible schema baseline. See [Database Foundation](../docs/DATABASE.md) and [Engineering Progress Log](../docs/PROGRESS_LOG.md).

Before the next schema change:
1. Verify the installed Supabase CLI version and consult current CLI documentation.
2. Pull/reconcile the remote schema and migration history into a local project using the supported remote workflow.
3. Review the generated migration/baseline carefully; do not blindly replay it against the active database.
4. Commit the complete reviewed baseline and any new incremental migration files.
5. Apply future schema changes through reviewed migration files to the intended environment.
6. Run Supabase security and performance advisors after each schema change.

Do not put database passwords, service-role keys, worker tokens or provider secrets in this repository.


## Forensic recovery artifact

A read-only catalog snapshot is available at `supabase/recovery/live_schema_snapshot_20261219.sql` on branch `recovery/schema-baseline-reconstruction`. It is not a deployable migration or a verified clean-install baseline. Do not replay it. It is a recovery aid only; see the progress log for missing coverage and validation requirements.


## Schema recovery status

The forensic catalog reconstruction is stored at `recovery/live_schema_snapshot_20261219.sql` on the recovery branch. It is not a deployable migration. It includes the extracted public table definitions, constraints, functions, triggers, indexes, RLS policies and public table grants, but does not yet cover all managed Supabase configuration or pass clean replay validation. Do not apply it to production. See `docs/PROGRESS_LOG.md` for the exact remaining gaps and the temporary validation-branch cost gate.
