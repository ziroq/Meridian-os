# Meridian Security Baseline

## Authentication
Supabase Auth owns identity and session lifecycle. The frontend uses only the project URL and publishable key. Passwords and access tokens are never logged. Signup explicitly sets `emailRedirectTo` to the current application origin so confirmation returns to the deployed app rather than a local development URL. The production origin and any required preview origins must be present in Supabase Auth's allowed redirect URLs; keep the canonical production Site URL set to the production app. Password reset, email confirmation, MFA and account recovery must be tested before production launch.

## Tenant isolation
Every business record carries organization_id. RLS is enabled for every table in the exposed public schema. Policies scope access to an authenticated organisation membership. Cross-tenant foreign keys are constrained by composite keys. A hidden navigation item is never treated as a security control.

## Privilege model
Initial roles are owner, admin, member and viewer. The initial schema establishes role storage and creator-owned workspace setup. Full invitation, role-change and fine-grained capability management require a server-authorised workflow before team launch. Do not let a browser user promote themselves or another user.

## Secrets
Only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY may be exposed to the browser. Never expose service_role, secret API keys, database passwords, provider OAuth secrets or webhook signing secrets in frontend code, Git history or public build logs.

## Audit and events
Audit history is written by a database trigger using a private function. Authenticated clients can read audit rows for their tenant but cannot directly forge, edit or delete them. Business event and audit history are append-only through the client grants.

## Automation safety
No email, payment, refund, contract, deletion or other consequential external action may run autonomously by default. Persist an approval request, actor, payload, decision, expiry and outcome. Verify provider results; a sent reminder is not a recovered payment.

## Data handling
Validate imports, normalise dates/currency, prevent CSV formula injection on exports, restrict file access, provide deletion/export processes and avoid collecting data not needed for the workflow.

## Launch gate
Before production: test cross-tenant reads/writes, invitation abuse, role escalation, auth recovery, session revocation expectations, rate limits, audit completeness, backup/restore, dependency vulnerabilities and provider webhook verification.
