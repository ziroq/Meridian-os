-- Recovered from supabase_migrations.schema_migrations (applied SQL).
-- Keep the SECURITY DEFINER membership helper outside the exposed Data API schema.
-- Existing RLS policies retain their function dependency when PostgreSQL moves the function.

begin;

alter function public.is_org_editor(uuid) set schema private;

revoke all on function private.is_org_editor(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_org_editor(uuid) to authenticated;

commit;
