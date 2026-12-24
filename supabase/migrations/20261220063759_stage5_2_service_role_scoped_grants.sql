-- Recovered from supabase_migrations.schema_migrations (applied SQL).
GRANT SELECT ON TABLE public.organizations TO service_role;
GRANT SELECT, INSERT, DELETE ON TABLE public.organization_memberships TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workflow_definitions TO service_role;
