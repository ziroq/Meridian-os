-- Recovered from supabase_migrations.schema_migrations (applied SQL).
revoke execute on function public.decide_approval(uuid, text, text) from public, anon, authenticated;
