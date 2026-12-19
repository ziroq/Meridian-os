-- Stage 5 approval gate and resume tests.
-- Run against a disposable Supabase test database with at least one auth.users row.
-- All inserted test data is rolled back.

BEGIN;

DO $test$
DECLARE
  v_user uuid;
  v_org uuid;
  v_workflow uuid;
  v_run_approved uuid;
  v_run_rejected uuid;
  v_run_expired uuid;
  v_approval_approved uuid;
  v_approval_rejected uuid;
  v_approval_expired uuid;
  v_result jsonb;
  v_status text;
BEGIN
  SELECT id INTO v_user FROM auth.users ORDER BY created_at LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Seed at least one auth.users row before running approval tests';
  END IF;

  INSERT INTO public.organizations(name,slug,created_by)
  VALUES ('Stage 5 approval test','stage5-approval-' || substr(gen_random_uuid()::text,1,8),v_user)
  RETURNING id INTO v_org;

  INSERT INTO public.organization_memberships(organization_id,user_id,role)
  VALUES (v_org,v_user,'owner');

  INSERT INTO public.workflow_definitions(
    organization_id,name,trigger_type,definition,is_enabled,version,created_by
  ) VALUES (
    v_org,'Stage 5 approval test','manual','{"steps":[]}'::jsonb,true,1,v_user
  ) RETURNING id INTO v_workflow;

  INSERT INTO public.workflow_runs(organization_id,workflow_id,status)
  VALUES (v_org,v_workflow,'waiting_approval') RETURNING id INTO v_run_approved;

  INSERT INTO public.workflow_runs(organization_id,workflow_id,status)
  VALUES (v_org,v_workflow,'waiting_approval') RETURNING id INTO v_run_rejected;

  INSERT INTO public.workflow_runs(organization_id,workflow_id,status)
  VALUES (v_org,v_workflow,'waiting_approval') RETURNING id INTO v_run_expired;

  INSERT INTO public.approvals(
    organization_id,workflow_run_id,action_type,action_payload,status,expires_at,idempotency_key,step_index
  ) VALUES (
    v_org,v_run_approved,'test.approval','{}'::jsonb,'pending',now()+interval '1 hour','approval-test-approved',0
  ) RETURNING id INTO v_approval_approved;

  INSERT INTO public.approvals(
    organization_id,workflow_run_id,action_type,action_payload,status,expires_at,idempotency_key,step_index
  ) VALUES (
    v_org,v_run_rejected,'test.approval','{}'::jsonb,'pending',now()+interval '1 hour','approval-test-rejected',0
  ) RETURNING id INTO v_approval_rejected;

  INSERT INTO public.approvals(
    organization_id,workflow_run_id,action_type,action_payload,status,expires_at,idempotency_key,step_index
  ) VALUES (
    v_org,v_run_expired,'test.approval','{}'::jsonb,'pending',now()-interval '1 minute','approval-test-expired',0
  ) RETURNING id INTO v_approval_expired;

  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);

  v_result := public.decide_approval(v_approval_approved,'approved','test approval');
  IF v_result->>'status' <> 'approved' THEN
    RAISE EXCEPTION 'Approval decision did not return approved';
  END IF;

  SELECT status INTO v_status FROM public.workflow_runs WHERE id=v_run_approved;
  IF v_status <> 'queued' THEN
    RAISE EXCEPTION 'Approved workflow was not queued for resume: %',v_status;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.job_queue
    WHERE organization_id=v_org
      AND job_type='workflow.resume'
      AND payload->>'workflow_run_id'=v_run_approved::text
      AND idempotency_key='workflow-resume:' || v_approval_approved::text
  ) THEN
    RAISE EXCEPTION 'Approval did not enqueue an idempotent resume job';
  END IF;

  v_result := public.decide_approval(v_approval_rejected,'rejected','test rejection');
  SELECT status INTO v_status FROM public.workflow_runs WHERE id=v_run_rejected;
  IF v_result->>'status' <> 'rejected' OR v_status <> 'failed' THEN
    RAISE EXCEPTION 'Rejected approval did not fail the workflow';
  END IF;

  v_result := public.decide_approval(v_approval_expired,'approved','expired test');
  SELECT status INTO v_status FROM public.workflow_runs WHERE id=v_run_expired;
  IF v_result->>'status' <> 'expired' OR v_status <> 'failed' THEN
    RAISE EXCEPTION 'Expired approval did not expire and fail the workflow';
  END IF;
END;
$test$;

ROLLBACK;
