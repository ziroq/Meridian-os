-- Run against a disposable Supabase test database with at least one auth.users row.
-- All inserted test data is rolled back at the end.

BEGIN;

DO $test$
DECLARE
  v_user uuid;
  v_org uuid;
  v_job_one uuid;
  v_job_two uuid;
  v_job_three uuid;
  v_job_four uuid;
  v_worker_one uuid := gen_random_uuid();
  v_worker_two uuid := gen_random_uuid();
  v_worker_three uuid := gen_random_uuid();
  v_worker_four uuid := gen_random_uuid();
  v_worker_five uuid := gen_random_uuid();
  v_worker_six uuid := gen_random_uuid();
  v_claimed public.job_queue;
  v_status text;
  v_completed boolean;
  v_final_status text;
BEGIN
  SELECT id INTO v_user FROM auth.users ORDER BY created_at LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Seed at least one auth.users row before running the Stage 5 queue tests';
  END IF;

  INSERT INTO public.organizations (name, slug, created_by)
  VALUES (
    'Stage 5 queue test',
    'stage5-queue-' || substr(gen_random_uuid()::text, 1, 8),
    v_user
  )
  RETURNING id INTO v_org;

  INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key, run_at)
  VALUES (v_org, 'system.test', '{}'::jsonb, 'stage5-test-one', now() - interval '1 minute')
  RETURNING id INTO v_job_one;

  INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key, run_at)
  VALUES (v_org, 'system.test', '{}'::jsonb, 'stage5-test-two', now() - interval '1 minute')
  RETURNING id INTO v_job_two;

  BEGIN
    INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key)
    VALUES (v_org, 'system.test', '{}'::jsonb, 'stage5-test-one');
    RAISE EXCEPTION 'Duplicate idempotency key was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key)
    VALUES (v_org, 'workflow.execute', jsonb_build_object('workflow_run_id', 'stage5-test-run'), 'workflow-job-one');

    INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key)
    VALUES (v_org, 'workflow.execute', jsonb_build_object('workflow_run_id', 'stage5-test-run'), 'workflow-job-two');

    RAISE EXCEPTION 'Duplicate workflow run enqueue was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  SELECT * INTO v_claimed FROM public.claim_jobs(v_worker_one, 1, 15);
  IF v_claimed.id IS DISTINCT FROM v_job_one THEN
    RAISE EXCEPTION 'First worker did not claim the first queued job';
  END IF;

  SELECT * INTO v_claimed FROM public.claim_jobs(v_worker_two, 1, 15);
  IF v_claimed.id IS DISTINCT FROM v_job_two THEN
    RAISE EXCEPTION 'Second worker did not receive a different job';
  END IF;

  UPDATE public.job_queue
  SET locked_until = now() - interval '1 second'
  WHERE id = v_job_one;

  SELECT * INTO v_claimed FROM public.claim_jobs(v_worker_three, 1, 15);
  IF v_claimed.id IS DISTINCT FROM v_job_one OR v_claimed.attempts <> 2 THEN
    RAISE EXCEPTION 'Expired lease was not safely reclaimed';
  END IF;

  v_completed := public.complete_job(v_job_one, v_worker_one, '{}'::jsonb);
  IF v_completed IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Stale worker was allowed to complete a reclaimed job';
  END IF;

  v_completed := public.complete_job(v_job_one, v_worker_three, '{"test":"passed"}'::jsonb);
  IF v_completed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Current lease owner could not complete the job';
  END IF;

  v_status := public.fail_job(v_job_two, v_worker_two, 'synthetic transient failure', true, 5);
  IF v_status <> 'retry_scheduled' THEN
    RAISE EXCEPTION 'Retry scheduling failed: %', v_status;
  END IF;

  UPDATE public.job_queue SET run_at = now() - interval '1 second' WHERE id = v_job_two;
  SELECT * INTO v_claimed FROM public.claim_jobs(v_worker_four, 1, 15);
  IF v_claimed.id IS DISTINCT FROM v_job_two THEN
    RAISE EXCEPTION 'Retryable job was not reclaimed';
  END IF;

  v_status := public.fail_job(v_job_two, v_worker_four, 'synthetic permanent failure', false, 5);
  IF v_status <> 'dead_lettered' THEN
    RAISE EXCEPTION 'Non-retryable job was not dead-lettered: %', v_status;
  END IF;

  INSERT INTO public.job_queue (organization_id, job_type, payload, idempotency_key, max_attempts)
  VALUES (v_org, 'system.test', '{}'::jsonb, 'stage5-test-exhausted', 1)
  RETURNING id INTO v_job_three;

  SELECT * INTO v_claimed FROM public.claim_jobs(v_worker_five, 1, 15);
  IF v_claimed.id IS DISTINCT FROM v_job_three THEN
    RAISE EXCEPTION 'Maximum-attempts test job was not claimed';
  END IF;

  UPDATE public.job_queue SET locked_until = now() - interval '1 second' WHERE id = v_job_three;
  PERFORM * FROM public.claim_jobs(v_worker_six, 1, 15);

  SELECT status INTO v_final_status FROM public.job_queue WHERE id = v_job_three;
  IF v_final_status <> 'failed' THEN
    RAISE EXCEPTION 'Expired job at maximum attempts was not dead-lettered';
  END IF;
END;
$test$;

ROLLBACK;
