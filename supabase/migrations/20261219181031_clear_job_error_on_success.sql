-- Recovered from supabase_migrations.schema_migrations (applied SQL).
CREATE OR REPLACE FUNCTION public.complete_job(
  p_job_id uuid,
  p_worker_id uuid,
  p_result jsonb DEFAULT '{}'::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.job_queue
  SET
    status = 'succeeded',
    result = coalesce(p_result, '{}'::jsonb),
    completed_at = now(),
    last_error = NULL,
    locked_until = NULL,
    locked_by = NULL,
    updated_at = now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > now();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$function$;
