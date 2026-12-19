# Meridian Test and Verification Plan

## Current verification status — 2026-12-19
- Active Supabase project: csprkdsiqbgvcuuiezsb; use this project only for Meridian.
- Frontend typecheck and production build: passing on recent PR commits; final head-commit check is still running.
- Netlify previews for the latest branch commits: ready or building; latest head deployment is being verified.
- Authentication: user completed email sign-up and confirmation; confirmation email was delivered (reported in spam). Database confirms the latest account has one owner membership and a newly created workspace.
- Workspace creation: verified against the database; organisation and owner-membership audit records were written.
- Password recovery: manual end-to-end verification still pending.
- Stage 5 queue worker: deployed as process-jobs Edge Function, version 2.
- Queue worker direct smoke test: passed; a synthetic system.health_check job was claimed once and completed with status succeeded.
- Scheduled worker: meridian-process-jobs is active every minute; scheduled invocation returned HTTP 200 and the worker logged a successful empty batch.
- Queue tests: supabase/tests/stage5_job_queue.sql executed successfully inside a transaction and rolled back. It covers idempotency, independent worker claims, lease recovery, stale-worker rejection, retry scheduling, completion and dead-lettering.
- Only system.health_check currently has an executable handler. Unknown job types are rejected and dead-lettered; no customer-facing workflow automation is enabled by this worker.
- Deno Edge Function CI has been added. Its latest check is pending; an earlier check passed before the worker import was changed to a Deno URL import.
- The remote database has eight pre-existing migrations plus three Stage 5 worker migrations. The original eight migration source files are not yet present in this repository; restore/reconstruct the baseline migration history before relying on clean-environment replay.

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
Use a test workspace and synthetic records only. Confirm that customer creation, invoice creation, outstanding balance and overdue calculations agree with database rows. Test two separate users in two separate workspaces before loading any real customer data. Monitor queue age, retry count, dead-letter count and function errors. Complete password-recovery testing before first-client onboarding.
