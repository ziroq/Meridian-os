# Schema snapshot is stale — read this first

`live_schema_snapshot_20261219.sql` was captured on 2026-12-19, before the Stage 5 permission and approval changes.

It is out of date in these ways:
- Business event, job queue and workflow write policies still allow any member to insert. Current live policies are server-only for these tables.
- Business record write policies allow any member to write. Current live policies restrict deletes to owners and admins, and viewers cannot write.
- `public.decide_approval` is still listed with its old grants. Signed-in access has been revoked.
- `public.decide_my_workflow_approval` is missing. It was added after the snapshot.

Do not use the snapshot as a reference for current security or replay it against any database.

The authoritative source of changes is the migrations in `supabase/migrations/`. The Stage 5 changes are:
- `20261222000000_stage5_write_integrity_and_role_policies.sql`
- `20261222000100_stage5_revoke_public_decide_approval.sql`
- `20261222000200_stage5_user_workflow_approval_decisions.sql`

Regenerating the snapshot from the live database is still an open task.
