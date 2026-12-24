-- Recovered from supabase_migrations.schema_migrations (applied SQL).
ALTER TABLE public.approvals
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS step_index integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS decision_note text;

ALTER TABLE public.approvals
  ADD CONSTRAINT approvals_organization_id_idempotency_key_key
  UNIQUE (organization_id, idempotency_key);

DROP POLICY IF EXISTS approvals_members_insert ON public.approvals;
DROP POLICY IF EXISTS approvals_members_update ON public.approvals;
DROP POLICY IF EXISTS approvals_members_delete ON public.approvals;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.approvals FROM authenticated;
GRANT SELECT ON TABLE public.approvals TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.approvals TO service_role;

DROP INDEX IF EXISTS public.job_queue_workflow_run_unique;
CREATE UNIQUE INDEX job_queue_workflow_run_unique
ON public.job_queue (organization_id, (payload ->> 'workflow_run_id'))
WHERE job_type = 'workflow.execute'
  AND payload ? 'workflow_run_id'
  AND status IN ('queued', 'running');

CREATE OR REPLACE FUNCTION public.decide_approval(
  p_approval_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
  v_workflow_run_id uuid;
  v_status text;
  v_step_index integer;
  v_expires_at timestamptz;
  v_role text;
  v_updated integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '28000';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id, workflow_run_id, status, step_index, expires_at
  INTO v_organization_id, v_workflow_run_id, v_status, v_step_index, v_expires_at
  FROM public.approvals
  WHERE id = p_approval_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approval not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT role INTO v_role
  FROM public.organization_memberships
  WHERE organization_id = v_organization_id
    AND user_id = v_user_id;

  IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only workspace owners and admins can decide approvals' USING ERRCODE = '42501';
  END IF;

  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'Approval is no longer pending' USING ERRCODE = '55000';
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    UPDATE public.approvals
    SET status = 'expired',
        decided_by = v_user_id,
        decided_at = now(),
        decision_note = pg_catalog.left(p_reason, 2000)
    WHERE id = p_approval_id;

    IF v_workflow_run_id IS NOT NULL THEN
      UPDATE public.workflow_runs
      SET status = 'failed',
          last_error = 'Approval expired',
          finished_at = now(),
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object('last_approval_id', p_approval_id, 'last_approval_status', 'expired'),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';
    END IF;

    RETURN jsonb_build_object('approval_id', p_approval_id, 'status', 'expired');
  END IF;

  UPDATE public.approvals
  SET status = p_decision,
      decided_by = v_user_id,
      decided_at = now(),
      decision_note = pg_catalog.left(p_reason, 2000)
  WHERE id = p_approval_id;

  IF v_workflow_run_id IS NOT NULL THEN
    IF p_decision = 'approved' THEN
      UPDATE public.workflow_runs
      SET status = 'queued',
          last_error = NULL,
          finished_at = NULL,
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object(
              'pending_approval_id', NULL,
              'resume_from_step_index', v_step_index + 1,
              'last_approval_id', p_approval_id,
              'last_approval_status', 'approved'
            ),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';

      GET DIAGNOSTICS v_updated = ROW_COUNT;
      IF v_updated <> 1 THEN
        RAISE EXCEPTION 'Workflow run is not waiting for this approval' USING ERRCODE = '55000';
      END IF;

      INSERT INTO public.job_queue (
        organization_id, job_type, payload, idempotency_key
      )
      VALUES (
        v_organization_id,
        'workflow.resume',
        jsonb_build_object('workflow_run_id', v_workflow_run_id),
        'workflow-resume:' || p_approval_id::text
      )
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING;
    ELSE
      UPDATE public.workflow_runs
      SET status = 'failed',
          last_error = 'Approval rejected',
          finished_at = now(),
          output_snapshot = coalesce(output_snapshot, '{}'::jsonb)
            || jsonb_build_object(
              'last_approval_id', p_approval_id,
              'last_approval_status', 'rejected'
            ),
          updated_at = now()
      WHERE id = v_workflow_run_id
        AND organization_id = v_organization_id
        AND status = 'waiting_approval';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'approval_id', p_approval_id,
    'status', p_decision,
    'workflow_run_id', v_workflow_run_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.decide_approval(uuid, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.decide_approval(uuid, text, text) TO authenticated;
