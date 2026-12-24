-- Recovered from supabase_migrations.schema_migrations (applied SQL).
GRANT SELECT, UPDATE ON TABLE public.workflow_runs TO service_role;
GRANT SELECT ON TABLE public.workflow_definitions TO service_role;
GRANT INSERT ON TABLE public.business_events TO service_role;
