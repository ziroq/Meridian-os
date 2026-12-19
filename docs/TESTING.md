# Meridian Test and Verification Plan

## Current verification status — 2026-12-19
- Active Supabase project: csprkdsiqbgvcuuiezsb; use this project only for Meridian.
- Frontend typecheck and production build: passed for the current public-entry branch after the atomic workspace-creation fix.
- Netlify preview for the current branch: ready.
- Authentication: user completed email sign-up and confirmation; confirmation email was delivered (reported in spam). Database confirms the latest account has one owner membership and a newly created workspace.
- Workspace creation: verified against the database; organisation and owner-membership audit records were written.
- Password recovery: manual end-to-end verification still pending.
- Stage 5 queue worker: deployed as the process-jobs Supabase Edge Function.
- Queue worker direct smoke test: passed; one synthetic system.health_check job was claimed once and completed with status succeeded.
- Queue database tests: passed inside a rolled-back transaction for independent worker claims, expired lease recovery, retry scheduling, dead-letter handling and completion.
- Cron schedule: meridian-process-jobs is active at one-minute intervals; a successful post-fix scheduled run still needs confirmation.
- Only the system.health_check job type currently has an executable handler. Unknown job types are rejected and dead-lettered; no customer-facing workflow automation is enabled by this worker.
- The remote database has eight pre-existing migrations plus the Stage 5 worker migrations. The original eight migration source files are not yet present in this repository; restore/reconstruct the baseline migration history before relying on clean-environment replay.

## Required automated tests
1. Authentication: sign-up, email confirmation, sign-in, sign-out, expired session and recovery.
2. Tenant isolation: user A cannot select, insert, update or delete user B's organisation records.
3. Membership: creator can establish their own owner membership; non-members cannot join themselves; users cannot escalate roles.
4. Referential integrity: reject cross-tenant customer, project, invoice, quote and payment references.
5. Events/audit: create/update/delete writes one audit row; client cannot forge or mutate audit rows; event idempotency is enforced.
6. Workflow queue: duplicate idempotency key is rejected; attempts and status transitions are bounded; expired leases are recovered; stale workers cannot complete a reclaimed job; permanent and exhausted failures are visible in the dead-letter state.
7. Money: currencies remain grouped; amount paid cannot exceed invoice total; due-date and status calculations use explicit dates.
8. UI: 320px mobile, tablet and desktop; keyboard access; loading, empty, error and success states.

## Manual pilot checks
Use a test workspace and synthetic records only. Confirm that customer creation, invoice creation, outstanding balance and overdue calculations agree with database rows. Test two separate users in two separate workspaces before loading any real customer data. Confirm the worker's scheduled invocation succeeds and monitor queue age, retry count, dead-letter count and function errors.
