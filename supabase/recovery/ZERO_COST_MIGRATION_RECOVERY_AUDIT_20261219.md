# Zero-Cost Migration Recovery Audit — 2026-12-19

## Objective

Recover the Meridian database migration baseline without creating a paid Supabase branch and without changing the production database.

## Environment and safety

- Supabase project: `csprkdsiqbgvcuuiezsb` (Meridian; active healthy at last check).
- Repository: `ziroq/Meridian-os`.
- Working branch: `recovery/schema-baseline-reconstruction`.
- Production database operations in this recovery pass: read-only catalog/history inspection only.
- No Supabase branch was created. No paid compute was started. No production schema or data was changed.

## Evidence collected

### Live migration ledger

The live database reports 17 migration records:

| Version | Name |
|---|---|
| 20261218062058 | meridian_platform_foundation_stages_1_to_5 |
| 20261218062117 | fix_tenant_creation_optional_fks_and_audit |
| 20261218062139 | complete_shared_customer_delivery_workflow_model |
| 20261218062355 | add_rls_scoped_dashboard_summaries |
| 20261218062434 | index_foreign_key_access_paths |
| 20261219101931 | fix_audit_log_organization_scope |
| 20261219103448 | atomic_workspace_creation |
| 20261219103553 | use_invoker_for_workspace_creation |
| 20261219180123 | stage5_durable_job_worker_primitives |
| 20261219180208 | schedule_stage5_job_worker |
| 20261219180311 | fix_stage5_worker_queue_functions |
| 20261219180819 | stage5_workflow_run_job_idempotency |
| 20261219180919 | grant_stage5_worker_workflow_access |
| 20261219180941 | grant_stage5_worker_event_access |
| 20261219181031 | clear_job_error_on_success |
| 20261219181307 | stage5_approval_gates_and_resume |
| 20261219182757 | fix_organization_update_membership_policy |

### Repository migration files

The recovery branch contains only these two files under `supabase/migrations/`:

- `20261219000000_fix_audit_log_organization_scope.sql`
- `20261219000001_atomic_workspace_creation.sql`

Their version prefixes do not match the corresponding live ledger versions (`20261219101931` and `20261219103448`). The SQL contents resemble those two named changes, but filename/name similarity is not proof that the repository files are byte-for-byte or semantically identical to the applied migrations.

**Conclusion:** the repository does not currently contain a reconciled, reproducible copy of the 17-entry live migration history. The other 15 ledger entries have no matching migration files in the inspected repository state.

### Forensic schema snapshot

Source artifact: `supabase/recovery/live_schema_snapshot_20261219.sql`

The snapshot is catalog-derived, not original migration source. A lightweight structural consistency scan was run against the file:

| Check | Result |
|---|---:|
| File size | 106,276 characters |
| Public base-table definitions | 24 |
| Table constraints | 178 |
| Function definitions | 11 |
| Trigger definitions | 37 |
| Index definitions | 58 |
| Policy definitions | 78 |
| RLS enablement statements | 24 |
| Grant statements | 591 |
| Duplicate table definitions detected | 0 |
| Constraint targets without a matching table definition | 0 |
| Policy targets without a matching table definition | 0 |

The structural scan passed those narrow consistency checks. It is not a PostgreSQL parser, SQL execution, dependency validator, privilege validator, or clean-install replay. It does not establish that the file can be applied successfully.

## Additional zero-cost repository investigation

- Searched accessible repository commit history for migration/schema/database/Stage 5 changes.
- No original SQL source for the missing 15 migration versions was found in the inspected history.
- The logical database design document is explicitly an intended model, not an applied migration.
- The two available migration files can be used as evidence for their own contents, but not as a substitute for the missing migration source.

## Known coverage gaps

The forensic snapshot does not fully reproduce the Supabase environment. In particular, managed schemas and provider configuration are not fully represented, including auth/storage/vault internals, storage buckets, publication configuration, cron configuration, Edge Function deployment/secrets, ownership, comments, default ACLs and all non-table grants. Function/extension dependency order and full SQL replay remain untested.

## Safe next sequence

1. Keep production untouched.
2. Reconcile the two checked-in migration files against their actual live ledger entries; do not rename them merely to make version numbers look aligned.
3. Recover missing SQL from a trusted source if available: a prior repository export/backup or an authoritative schema-only dump.
4. If original source cannot be recovered, create a clearly labelled new baseline from a complete schema export and preserve the historical ledger separately. Do not fabricate 15 historical migration files.
5. Run local/static validation at no cost where possible.
6. Defer actual clean-database replay until a free isolated PostgreSQL target or an explicitly approved paid validation environment is available.

## Status

**Partial recovery.** The live ledger is inventoried, the forensic snapshot passes narrow structural consistency checks, and the repository/history gap is documented. The baseline is not yet reproducible or clean-replay verified. No production changes and no new charges were made.


## Live function and privilege comparison

A further read-only catalog comparison was run against the active database:

- `private.write_audit_log()` in the live database matches the function body in the checked-in audit migration. Its live execute privilege is limited to `postgres`.
- `public.create_workspace(text, text)` matches the checked-in workspace function's validation and insert logic. The checked-in SQL explicitly declares `SECURITY INVOKER`; the live catalog omits the clause, which is PostgreSQL's default invoker mode, so the effective mode is the same.
- Live execute privileges for `create_workspace(text, text)` are `authenticated` and `postgres`; no `anon` or `PUBLIC` execute grant was observed.

This confirms the relevant function definitions and effective access posture for these two changes at the time of inspection. It does **not** prove the checked-in files are the exact historical migration files, and it does not resolve the filename/version mismatch in the migration ledger.
