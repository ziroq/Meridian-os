-- Recovered from supabase_migrations.schema_migrations (applied SQL).
CREATE OR REPLACE FUNCTION public.claim_jobs(
  p_worker_id uuid,
  p_limit integer DEFAULT 10,
  p_lease_seconds integer DEFAULT 180
)
RETURNS SETOF public.job_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 25);
  v_lease_seconds integer := least(greatest(coalesce(p_lease_seconds, 180), 15), 900);
BEGIN
  IF p_worker_id IS NULL THEN
    RAISE EXCEPTION 'Worker ID is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.job_queue
  SET
    status = 'failed',
    locked_until = NULL,
    locked_by = NULL,
    last_error = coalesce(last_error, 'Worker lease expired after maximum attempts'),
    dead_lettered_at = now(),
    updated_at = now()
  WHERE status = 'running'
    AND locked_until <= now()
    AND attempts >= max_attempts;

  RETURN QUERY
  WITH candidates AS (
    SELECT id
    FROM public.job_queue
    WHERE
      (status = 'queued' AND run_at <= now())
      OR (status = 'running' AND locked_until <= now() AND attempts < max_attempts)
    ORDER BY run_at ASC, created_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.job_queue AS q
  SET
    status = 'running',
    attempts = q.attempts + 1,
    locked_until = now() + pg_catalog.make_interval(secs => v_lease_seconds),
    locked_by = p_worker_id,
    updated_at = now()
  FROM candidates
  WHERE q.id = candidates.id
  RETURNING q.*;
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.fail_job(
  p_job_id uuid,
  p_worker_id uuid,
  p_error text,
  p_retryable boolean DEFAULT true,
  p_retry_delay_seconds integer DEFAULT 60
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_status text;
BEGIN
  UPDATE public.job_queue
  SET
    status = CASE
      WHEN NOT coalesce(p_retryable, false) OR attempts >= max_attempts THEN 'failed'
      ELSE 'queued'
    END,
    run_at = CASE
      WHEN coalesce(p_retryable, false) AND attempts < max_attempts
        THEN now() + pg_catalog.make_interval(secs => least(greatest(coalesce(p_retry_delay_seconds, 60), 5), 3600))
      ELSE run_at
    END,
    last_error = pg_catalog.left(coalesce(p_error, 'Unknown job error'), 2000),
    dead_lettered_at = CASE
      WHEN NOT coalesce(p_retryable, false) OR attempts >= max_attempts THEN now()
      ELSE NULL
    END,
    locked_until = NULL,
    locked_by = NULL,
    updated_at = now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > now()
  RETURNING status INTO v_status;

  IF v_status IS NULL THEN
    RETURN 'lease_lost';
  END IF;

  IF v_status = 'failed' THEN
    RETURN 'dead_lettered';
  END IF;

  RETURN 'retry_scheduled';
END;
$function$;
