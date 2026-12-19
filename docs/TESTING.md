# Meridian Test and Verification Plan

## Current verification status — 2026-12-19
- Active Supabase project: csprkdsiqbgvcuuiezsb; use this project only for Meridian.
- Authentication: user completed email sign-up and confirmation; confirmation email was delivered (reported in spam). Workspace creation and owner membership were verified in the database.
- Password recovery: manual end-to-end verification still pending.
- Stage 5 queue worker: deployed as process-jobs Edge Function, version 6.
- Queue worker direct smoke test: passed; a synthetic system.health_check job was claimed and completed.
- Scheduled worker: meridian-process-jobs is active every minute; scheduled invocations return HTTP 200.
- Event-only workflow smoke test: passed; a version 1 workflow emitted two idempotent business events and completed.
- Approval/resume end-to-end smoke test: passed; workflow paused at approval, created a pending approval, owner approved it, an idempotent workflow.resume job was enqueued, and the worker resumed after the approval step and completed the workflow.
- Approval decision tests: passed for approved, rejected and expired decisions; verified queueing on approval, failure on rejection/expiry and idempotent resume enqueue. Tests ran inside a transaction and rolled back.
- Queue tests: supabase/tests/stage5_job_queue.sql passed inside a transaction and rolled back. Covers queue idempotency, one workflow-execution job per run, independent claims, lease recovery, stale-worker rejection, retry scheduling, completion and dead-lettering.
- Supported workflow steps: event.emit and approval.request. Arbitrary external actions are deliberately not executable; they require a separately designed, permissioned integration handler.
- CI: frontend and Deno Edge Function CI passed for worker revision 6f706e86d7d7456d2e6dd145b5dbdde00951f603; Deno Edge Function CI also passed for the organization-policy migration commit. Frontend CI for that migration commit is still completing.
- RLS isolation test passed for two synthetic workspaces: owner can update their own organisation; a user from another workspace cannot read, update, delete or insert customer records across the tenant boundary, and cannot update the other organisation. The original eight foundation SQL files are not yet present in this repository; restore/reconstruct the baseline before relying on clean-environment migration replay.
- Remaining Stage 5 gates: broader workflow state-transition coverage, worker observability/alerting, password-recovery QA and final CI/preview verification.

## Required automated tests
1. Authentication: sign-up, email confirmation, sign-in, sign-out, expired session and recovery.
2. Tenant isolation: user A cannot select, insert, update or delete user B's organisation records.
3. Membership: creator can establish their own owner membership; non-members cannot join themselves; users cannot escalate roles.
4. Referential integrity: reject cross-tenant customer, project, invoice, quote and payment references.
5. Events/audit: create/update/delete writes one audit row; client cannot forge or mutate audit rows; event idempotency is enforced.
6. Workflow queue and approvals: duplicate idempotency key is rejected; attempts and transitions are bounded; expired leases recover; stale workers cannot complete reclaimed jobs; failures dead-letter; owner/admin approval, rejection and expiry are enforced; approved runs resume exactly after the gate.
7. Money: currencies remain grouped; amount paid cannot exceed invoice total; due-date and status calculations use explicit dates.
8. UI: 320px mobile, tablet and desktop; keyboard access; loading, empty, error and success states.

## Manual pilot checks
Use a test workspace and synthetic records only. Confirm customer creation, invoice creation, outstanding balance and overdue calculations against database rows. Test two separate users in two separate workspaces before loading real customer data. Monitor queue age, retry count, dead-letter count and function errors. Complete password-recovery testing before first-client onboarding.
