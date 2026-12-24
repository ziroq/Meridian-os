-- Recovered from supabase_migrations.schema_migrations (applied SQL).
CREATE UNIQUE INDEX IF NOT EXISTS job_queue_workflow_run_unique
ON public.job_queue (organization_id, (payload ->> 'workflow_run_id'))
WHERE job_type = 'workflow.execute'
  AND payload ? 'workflow_run_id';
