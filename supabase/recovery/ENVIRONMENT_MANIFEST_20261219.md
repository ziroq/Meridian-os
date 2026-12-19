# Meridian Supabase Environment Manifest — 2026-12-19

This manifest records provider-level objects that are not represented by the public-schema forensic SQL snapshot. It is evidence for recovery and deployment documentation, not a script to provision or mutate production.

## Target

- Project: Meridian
- Project ref: `csprkdsiqbgvcuuiezsb`
- Region: `eu-west-1`
- PostgreSQL: 17.12
- Status at inspection: `ACTIVE_HEALTHY`
- Recovery method: read-only Supabase catalog and management API inspection.

## Installed extensions

| Extension | Version | Schema |
|---|---:|---|
| pg_cron | 1.6.4 | pg_catalog |
| pg_net | 0.20.4 | public |
| pg_stat_statements | 1.11 | extensions |
| pgcrypto | 1.3 | extensions |
| plpgsql | 1.0 | pg_catalog |
| supabase_vault | 0.3.2 | vault |
| uuid-ossp | 1.1 | extensions |

The Supabase extension listing also exposes many available-but-not-installed extensions. They are not part of this installed inventory and must not be added to a baseline automatically.

## Scheduled jobs

One active cron job was found:

- Name: `meridian-process-jobs`
- Schedule: `* * * * *` (once per minute)
- Calls the deployed `process-jobs` Edge Function through `net.http_post`.
- Adds the worker token from Vault secret `meridian_worker_cron_token` to the request header.
- Uses a 10-second HTTP timeout.

The secret's presence was confirmed without reading or recording its value. Never commit the secret or decrypted value to Git.

## Edge Functions

One deployed Edge Function was found:

- Name: `process-jobs`
- Status: ACTIVE
- Version: 6
- JWT verification: disabled at the gateway; the handler enforces a separate worker-token check via `verify_worker_token`.
- Source was retrieved from the deployed version and preserved at `supabase/functions/process-jobs/index.ts`.
- Deployed source SHA-256: `03b58f1a132ef002c2a092d8cb756c63bd1398e5ac06d2213eae39dfd1be9204`.

The source file is a recovery copy of the deployed version. It has not been redeployed or changed in production.

## Storage and Realtime publication

- Storage buckets: none found.
- Published tables: none found in `pg_publication_tables`.

These are observed current states, not a requirement that Meridian never use Storage or Realtime. Add those resources intentionally when the product needs them.

## Worker database security boundary

The following RPC functions are SECURITY DEFINER, owned by `postgres`, use an empty search_path, and are executable only by `service_role` and `postgres`:

- `verify_worker_token(text)`
- `claim_jobs(uuid, integer, integer)`
- `complete_job(uuid, uuid, jsonb)`
- `fail_job(uuid, uuid, text, boolean, integer)`

The cron token secret exists in Vault. Its value was not retrieved. This is the expected worker-only access pattern observed at inspection.

## Security advisor findings requiring deliberate remediation

Supabase's current security checks reported:

1. **Leaked Password Protection Disabled** — Auth setting. The available connected Supabase operations do not expose an Auth configuration update action in this session. Do not claim it is enabled.
2. **SECURITY DEFINER RPC callable by authenticated users** — `public.decide_approval(uuid, text, text)`. Its body checks `auth.uid()`, requires an organization membership role of owner/admin, locks the approval row, only accepts approved/rejected decisions, handles expiry, and resumes the workflow idempotently. It uses an empty search_path. The linter warning is therefore recorded as a review item, not blindly "fixed" by switching to invoker mode, which could break the privileged cross-table transaction under RLS. Keep this warning visible until a dedicated authorization test suite proves the design or a safer replacement is implemented.
3. **pg_net installed in public schema** — the active cron job depends on `net.http_post`. Moving the extension without a dependency-aware migration and validation could break the worker schedule. Leave unchanged until an isolated migration can be tested.

The performance advisor also reported 45 unused indexes. The database has very small test-data volumes; "unused" is not enough evidence to drop indexes that may be needed by future workloads or foreign-key access paths. No index was removed.

## Recovery limitations

This manifest does not reconstruct Supabase-managed Auth/Storage schemas, provider-level Auth settings, secrets, Edge Function environment configuration, ownership, all default ACLs, or the full extension installation SQL. It does not replace a complete provider backup or a clean database replay.

No production settings, extensions, cron jobs, secrets, tables, policies, or functions were modified during this inspection.
