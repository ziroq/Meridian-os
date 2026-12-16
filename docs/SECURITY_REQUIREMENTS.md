# Security Requirements
Security is a release gate.

## Identity and access
Managed authentication; server-side organisation membership and role checks; PostgreSQL RLS on all tenant tables; deny by default; least privilege; separate platform admin from customer admin; assess MFA for privileged access.

## Secrets and integrations
Never expose service-role keys, OAuth secrets or API tokens in browser code. Store credentials server-side, request minimum scopes, support revocation and disconnect, redact sensitive values from logs.

## Data protection
Minimise collection; define retention/export/deletion; encrypt in transit and use provider-supported at-rest encryption; never store card numbers/CVV; restrict conversation and financial access; use synthetic development data.

## Workflow safety
Validate actions server-side. Require approval by default for external communications, ad spend, refunds and financial changes. Enforce spend/frequency/recipient limits. Honour opt-outs. Use idempotency. Record actor, permission, action, time and result. Provide pause/cancel/human override.

## API/webhook safety
Verify signatures where supported; deduplicate IDs; validate schemas/timestamps; rate-limit public endpoints; prevent replay and cross-tenant access; validate uploads/CSV; parameterise database queries.

## Operations
Dependency/secret scanning where available; backups and tested restore; incident response and credential rotation; safe error logs; tenant-isolation and privilege-escalation tests; review privacy/legal duties per market.

## Release blockers
Any confirmed cross-tenant exposure, unauthorised financial action, secret leakage, broken payment verification or privilege escalation blocks release.
