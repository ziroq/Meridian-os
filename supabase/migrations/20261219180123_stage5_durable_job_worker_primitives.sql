-- Recovered from supabase_migrations.schema_migrations (applied SQL).
ALTER TABLE public.job_queue
  ADD COLUMN IF NOT EXISTS locked_by uuid,
  ADD COLUMN IF NOT EXISTS result jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz;

DROP POLICY IF EXISTS job_queue_members_update ON public.job_queue;
DROP POLICY IF EXISTS job_queue_members_delete ON public.job_queue;
DROP POLICY IF EXISTS job_queue_members_insert ON public.job_queue;

CREATE POLICY job_queue_members_insert
ON public.job_queue
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_org_member(organization_id)
  AND status = 'queued'
  AND attempts = 0
  AND locked_until IS NULL
  AND locked_by IS NULL
  AND completed_at IS NULL
  AND dead_lettered_at IS NULL
);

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
  v_limit integer := pg_catalog.least(pg_catalog.greatest(pg_catalog.coalesce(p_limit, 10), 1), 25);
  v_lease_seconds integer := pg_catalog.least(pg_catalog.greatest(pg_catalog.coalesce(p_lease_seconds, 180), 15), 900);
BEGIN
  IF p_worker_id IS NULL THEN
    RAISE EXCEPTION 'Worker ID is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.job_queue
  SET
    status = 'failed',
    locked_until = NULL,
    locked_by = NULL,
    last_error = pg_catalog.coalesce(last_error, 'Worker lease expired after maximum attempts'),
    dead_lettered_at = pg_catalog.now(),
    updated_at = pg_catalog.now()
  WHERE status = 'running'
    AND locked_until <= pg_catalog.now()
    AND attempts >= max_attempts;

  RETURN QUERY
  WITH candidates AS (
    SELECT id
    FROM public.job_queue
    WHERE
      (status = 'queued' AND run_at <= pg_catalog.now())
      OR (status = 'running' AND locked_until <= pg_catalog.now() AND attempts < max_attempts)
    ORDER BY run_at ASC, created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT v_limit
  )
  UPDATE public.job_queue AS q
  SET
    status = 'running',
    attempts = q.attempts + 1,
    locked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_lease_seconds),
    locked_by = p_worker_id,
    updated_at = pg_catalog.now()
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
    result = pg_catalog.coalesce(p_result, '{}'::jsonb),
    completed_at = pg_catalog.now(),
    locked_until = NULL,
    locked_by = NULL,
    updated_at = pg_catalog.now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > pg_catalog.now();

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
      WHEN NOT pg_catalog.coalesce(p_retryable, false) OR attempts >= max_attempts THEN 'failed'
      ELSE 'queued'
    END,
    run_at = CASE
      WHEN pg_catalog.coalesce(p_retryable, false) AND attempts < max_attempts
        THEN pg_catalog.now() + pg_catalog.make_interval(secs => pg_catalog.least(pg_catalog.greatest(pg_catalog.coalesce(p_retry_delay_seconds, 60), 5), 3600))
      ELSE run_at
    END,
    last_error = pg_catalog.left(pg_catalog.coalesce(p_error, 'Unknown job error'), 2000),
    dead_lettered_at = CASE
      WHEN NOT pg_catalog.coalesce(p_retryable, false) OR attempts >= max_attempts THEN pg_catalog.now()
      ELSE NULL
    END,
    locked_until = NULL,
    locked_by = NULL,
    updated_at = pg_catalog.now()
  WHERE id = p_job_id
    AND status = 'running'
    AND locked_by = p_worker_id
    AND locked_until > pg_catalog.now()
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

CREATE OR REPLACE FUNCTION public.verify_worker_token(p_token text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_token IS NOT NULL
    AND pg_catalog.length(p_token) >= 32
    AND EXISTS (
      SELECT 1
      FROM vault.decrypted_secrets
      WHERE name = 'meridian_worker_cron_token'
        AND decrypted_secret = p_token
    );
$function$;

REVOKE ALL ON FUNCTION public.claim_jobs(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_job(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_job(uuid, uuid, text, boolean, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_worker_token(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_jobs(uuid, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_job(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_job(uuid, uuid, text, boolean, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_worker_token(text) TO service_role;
