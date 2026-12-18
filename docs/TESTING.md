# Meridian Test and Verification Plan

## Current verification status
- Supabase migrations: applied successfully to the designated Meridian project.
- Public schema: inspected after migration; verify all tables have RLS enabled.
- Frontend typecheck and production build: passed in GitHub Actions run [50239845632](https://github.com/ziroq/Meridian-os/actions/runs/50239845632) at commit `c535325987efee8aea7d45425b719198de1ba677`.
- Netlify production deploy: latest deployment `6b24d84b16e2aa42e6dac6ad` reported ready on 2026-12-18.
- Authentication email redirect: code now explicitly returns confirmation links to the current deployed origin; Supabase redirect allow-list and end-to-end confirmation still require verification.
- Browser QA and full authentication lifecycle testing remain required.

## Required automated tests
1. Authentication: sign-up, email confirmation, sign-in, sign-out, expired session and recovery.
2. Tenant isolation: user A cannot select, insert, update or delete user B's organisation records.
3. Membership: creator can establish their own owner membership; non-members cannot join themselves; users cannot escalate roles.
4. Referential integrity: reject cross-tenant customer, project, invoice, quote and payment references.
5. Events/audit: create/update/delete writes one audit row; client cannot forge or mutate audit rows; event idempotency is enforced.
6. Workflow queue: duplicate idempotency key is rejected; attempts and status transitions are bounded; expired leases are recoverable by a worker.
7. Money: currencies remain grouped; amount paid cannot exceed invoice total; due-date and status calculations use explicit dates.
8. UI: 320px mobile, tablet and desktop; keyboard access; loading, empty, error and success states.

## Manual pilot checks
Use a test workspace and synthetic records only. Confirm that customer creation, invoice creation, outstanding balance and overdue calculations agree with database rows. Test two separate users in two separate workspaces before loading any real customer data.
