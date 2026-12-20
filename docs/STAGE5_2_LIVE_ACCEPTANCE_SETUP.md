# Stage 5.2 live API acceptance test setup

This test targets the active Meridian Supabase project but uses a dedicated, empty test organization. Do not point it at a real customer workspace.

## What the test proves

The script signs in four test identities and calls the deployed `workflow-definitions` Edge Function:
- owner: can list, create and update a workflow;
- member: can list but cannot create or update;
- viewer: cannot update;
- non-member: cannot read the test organization's workflows;
- stale version: update is rejected with HTTP 409.

The script creates one disabled synthetic workflow. The API currently has no delete endpoint, so that single test record remains in the isolated test organization after the run.

## Part A — create four test identities (user action)

1. Open the same Meridian application URL used for your signup test.
2. Sign up four separate test accounts using email addresses you control:
   - one owner account;
   - one member account;
   - one viewer account;
   - one non-member account.
3. Confirm each account through its email if confirmation is enabled. Use test-only passwords. Do not send passwords or tokens to anyone.
4. Sign in to Meridian with the **owner test account** and create a workspace named `Meridian QA Sandbox`. This account becomes the workspace owner.
5. Sign out. The remaining three accounts do not need workspaces.

## Part B — assign test roles (user action)

1. Open the active Meridian project in Supabase Dashboard.
2. Open **SQL Editor** and run the query below after replacing the four email placeholders and the workspace name if you changed it.

```sql
select
  o.id as organization_id,
  o.name,
  u.email,
  m.role
from public.organizations o
join public.organization_memberships m on m.organization_id = o.id
join auth.users u on u.id = m.user_id
where o.name = 'Meridian QA Sandbox'
order by u.email;
```

3. Copy the `organization_id` returned. Confirm the owner test account appears with role `owner`.
4. Assign the member and viewer accounts. Replace the email placeholders and the organization UUID:

```sql
insert into public.organization_memberships (organization_id, user_id, role)
select 'REPLACE_WITH_ORGANIZATION_UUID'::uuid, u.id, 'member'
from auth.users u
where lower(u.email) = lower('MEMBER_TEST_EMAIL')
on conflict (organization_id, user_id)
do update set role = excluded.role;

insert into public.organization_memberships (organization_id, user_id, role)
select 'REPLACE_WITH_ORGANIZATION_UUID'::uuid, u.id, 'viewer'
from auth.users u
where lower(u.email) = lower('VIEWER_TEST_EMAIL')
on conflict (organization_id, user_id)
do update set role = excluded.role;
```

5. Verify all four identities and roles. The non-member account must not appear:

```sql
select u.email, m.role
from public.organization_memberships m
join auth.users u on u.id = m.user_id
where m.organization_id = 'REPLACE_WITH_ORGANIZATION_UUID'::uuid
order by u.email;
```

## Part C — run the test locally (user action)

Run from a computer with Deno 2 installed and internet access. In PowerShell, set the variables for this terminal session (replace every placeholder):

```powershell
$env:SUPABASE_URL = "https://YOUR_PROJECT_REF.supabase.co"
$env:SUPABASE_ANON_KEY = "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
$env:MERIDIAN_TEST_ORGANIZATION_ID = "YOUR_TEST_ORGANIZATION_UUID"

$env:MERIDIAN_TEST_OWNER_EMAIL = "OWNER_TEST_EMAIL"
$env:MERIDIAN_TEST_OWNER_PASSWORD = "OWNER_TEST_PASSWORD"
$env:MERIDIAN_TEST_MEMBER_EMAIL = "MEMBER_TEST_EMAIL"
$env:MERIDIAN_TEST_MEMBER_PASSWORD = "MEMBER_TEST_PASSWORD"
$env:MERIDIAN_TEST_VIEWER_EMAIL = "VIEWER_TEST_EMAIL"
$env:MERIDIAN_TEST_VIEWER_PASSWORD = "VIEWER_TEST_PASSWORD"
$env:MERIDIAN_TEST_NONMEMBER_EMAIL = "NONMEMBER_TEST_EMAIL"
$env:MERIDIAN_TEST_NONMEMBER_PASSWORD = "NONMEMBER_TEST_PASSWORD"

$env:MERIDIAN_ALLOW_TEST_WORKFLOW_CREATE = "true"
deno run --allow-env --allow-net scripts/stage5-2-live-smoke.ts
```

Get the project URL and publishable/anon key from Supabase Dashboard → Project Settings → API. The script exchanges the four local email/password pairs for short-lived access tokens itself. Secrets remain in your terminal environment; never commit them or paste them into chat.

Expected final output includes `COMPLETE` and all checks marked `PASS`. If any check fails, stop and share only the error text with credentials, tokens and email addresses removed.

## What happens after the test

The engineer reviews the output, fixes any API defect, and records the evidence. Only after all checks pass can Stage 5.2 be accepted. The workflow UI remains feature-gated and no frontend deployment is implied by this test.

## Automated production acceptance (preferred)

A guarded GitHub Actions workflow and a production runner are now available:
- Workflow: `.github/workflows/stage5-2-production-acceptance.yml`
- Runner: `scripts/stage5-2-production-acceptance.ts`

The runner creates five uniquely named temporary Auth users (owner, admin, member, viewer, outsider), assigns four temporary memberships in the supplied QA organization, signs in through Supabase Auth, and calls the deployed production Edge Function. It verifies owner/admin creation, owner listing/update, member read but no writes, viewer write denial, outsider tenant denial, stale-version conflict, and invalid-token rejection. It deletes only the workflows it created, the temporary memberships, and the temporary Auth users in its cleanup block. It never deletes the QA organization.

### One-time setup

**Use this automated route instead of Parts A and C above.** The production runner creates and removes its own temporary Auth identities and memberships. You do not need to create four test accounts or run the local Deno script.

1. In Meridian, create a dedicated workspace named `Meridian QA Sandbox`. Do not use a customer workspace. If you already have a workspace named `Meridian test`, use it only if you confirm it is reserved for QA and contains no real customer data.
2. In Supabase Dashboard → SQL Editor, retrieve the workspace UUID with this read-only query:

```sql
select id, name
from public.organizations
where name in ('Meridian QA Sandbox', 'Meridian test')
order by created_at desc;
```

3. Keep the UUID of the confirmed QA-only workspace for the workflow input. Do not use a production/customer workspace.
3. In GitHub, open the Meridian repository → **Settings → Secrets and variables → Actions → New repository secret**. Add:
   - `MERIDIAN_SUPABASE_URL` — the production Supabase project URL.
   - `MERIDIAN_SUPABASE_ANON_KEY` — the project's publishable/anon key.
   - `MERIDIAN_SUPABASE_SERVICE_ROLE_KEY` — the production service-role key. Store it only as a GitHub secret; never put it in a file, commit, chat message, or workflow input.
4. Keep the service-role key restricted to this private repository workflow. Do not expose it to frontend builds or pull-request workflows.

### Run it

1. Open **Actions → Stage 5.2 Production Acceptance → Run workflow**.
2. Select branch `recovery/schema-baseline-reconstruction`.
3. Enter the dedicated QA organization UUID.
4. Enter exactly `RUN_STAGE_5_2_PRODUCTION_ACCEPTANCE` in the confirmation field.
5. Start the workflow and inspect its step output. A successful run ends with `RESULT: ALL PRODUCTION ACCEPTANCE CHECKS PASSED`.

The job is manual-only and does not run on pushes or pull requests. It refuses to execute without the exact confirmation string and all four required secrets/inputs. The script generates random temporary passwords and emails internally; they are not printed in logs. It does not enable workflows. If cleanup reports a warning, inspect the named QA records/users before rerunning.

**Important:** Do not enable `VITE_ENABLE_WORKFLOW_UI` based on a successful local integration run. Only a successful production acceptance run closes this validation gate.
