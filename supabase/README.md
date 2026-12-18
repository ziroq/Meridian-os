# Supabase project operations

The active Meridian Supabase project is `csprkdsiqbgvcuuiezsb` in the Meridian organisation (account connection named `xxr`). Do not use the duplicate Meridian project under the Ziroq organisation.

The remote project currently contains three applied migrations recorded in `supabase_migrations.schema_migrations`; see [Database Foundation](../docs/DATABASE.md) for their exact versions and names.

Before the next schema change:
1. Use the current Supabase CLI documentation and verify the installed CLI version.
2. Pull the remote schema into a local project using the current CLI's explicit remote workflow.
3. Review and commit the generated migration files.
4. Make future schema changes through reviewed migration files and apply them to the intended environment.
5. Run Supabase security and performance advisors after each schema change.

Do not put database passwords or service-role/secret keys in this repository.
