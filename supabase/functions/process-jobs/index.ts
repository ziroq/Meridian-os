import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type QueueJob = {
  id: string;
  organization_id: string;
  job_type: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

class JobFailure extends Error {
  retryable: boolean;
  constructor(message: string, retryable = true) {
    super(message);
    this.retryable = retryable;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function markWorkflowFailed(
  supabase: any,
  job: QueueJob,
  message: string,
) {
  const runId = job.payload?.workflow_run_id;
  if (typeof runId !== "string") return;

  await supabase
    .from("workflow_runs")
    .update({
      status: "failed",
      last_error: message.slice(0, 2000),
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("organization_id", job.organization_id)
    .eq("status", "running");
}

async function processWorkflowJob(
  supabase: any,
  job: QueueJob,
  workerId: string,
  resume = false,
) {
  const runId = job.payload?.workflow_run_id;
  if (typeof runId !== "string") {
    throw new JobFailure("Workflow job requires workflow_run_id", false);
  }

  const { data: run, error: runError } = await supabase
    .from("workflow_runs")
    .select("id, organization_id, workflow_id, status, attempt_count, started_at, input_snapshot, output_snapshot")
    .eq("id", runId)
    .eq("organization_id", job.organization_id)
    .maybeSingle();

  if (runError) throw new JobFailure(runError.message, true);
  if (!run) throw new JobFailure("Workflow run was not found in this organisation", false);

  if (["succeeded", "cancelled", "waiting_approval"].includes(run.status)) {
    return { skipped: true, workflow_run_id: run.id, status: run.status };
  }
  if (!["queued", "running"].includes(run.status)) {
    throw new JobFailure(`Workflow run cannot execute from status: ${run.status}`, false);
  }
  if (!run.workflow_id) throw new JobFailure("Workflow run has no workflow definition", false);

  const snapshot = isRecord(run.output_snapshot) ? run.output_snapshot : {};
  const resumeIndex = resume && Number.isInteger(snapshot.resume_from_step_index)
    ? Math.max(0, Number(snapshot.resume_from_step_index))
    : 0;

  const { error: startError } = await supabase
    .from("workflow_runs")
    .update({
      status: "running",
      started_at: run.started_at ?? new Date().toISOString(),
      attempt_count: run.attempt_count + 1,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", run.id)
    .eq("organization_id", job.organization_id)
    .in("status", ["queued", "running"]);

  if (startError) throw new JobFailure(startError.message, true);

  // Execute the immutable definition captured by the dispatcher. Never fetch the
  // mutable workflow_definitions row during a queued run.
  const inputSnapshot = isRecord(run.input_snapshot) ? run.input_snapshot : {};
  const workflowVersion = inputSnapshot.workflow_version;
  if (workflowVersion !== 1) {
    throw new JobFailure(`Unsupported workflow version in execution snapshot: ${String(workflowVersion)}`, false);
  }
  const definition = isRecord(inputSnapshot.workflow_definition)
    ? inputSnapshot.workflow_definition
    : null;
  if (!definition) {
    throw new JobFailure("Workflow execution snapshot is missing its definition", false);
  }
  const steps = Array.isArray(definition.steps) ? definition.steps : [];
  if (steps.length > 25) throw new JobFailure("Workflow exceeds the 25-step execution limit", false);
  if (resumeIndex > steps.length) throw new JobFailure("Workflow resume position is invalid", false);

  const completedSteps: Array<{ id: string; type: string; status: string }> =
    Array.isArray(snapshot.completed_steps) ? snapshot.completed_steps as Array<{ id: string; type: string; status: string }> : [];

  if (resume && Number.isInteger(snapshot.waiting_step_index)) {
    const approvedStep = steps[Number(snapshot.waiting_step_index)];
    if (
      isRecord(approvedStep) &&
      approvedStep.type === "approval.request" &&
      typeof approvedStep.id === "string" &&
      !completedSteps.some((step) => step.id === approvedStep.id)
    ) {
      completedSteps.push({ id: approvedStep.id, type: "approval.request", status: "approved" });
    }
  }

  for (let index = resumeIndex; index < steps.length; index += 1) {
    const rawStep = steps[index];
    if (!isRecord(rawStep)) throw new JobFailure("Workflow contains an invalid step", false);

    const stepId = rawStep.id;
    const stepType = rawStep.type;
    if (typeof stepId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(stepId)) {
      throw new JobFailure("Workflow step has an invalid id", false);
    }

    if (stepType === "event.emit") {
      const eventType = rawStep.event_type;
      if (typeof eventType !== "string" || !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(eventType)) {
        throw new JobFailure(`Workflow step ${stepId} has an invalid event_type`, false);
      }

      const eventPayload = isRecord(rawStep.payload) ? rawStep.payload : {};
      const { error: eventError } = await supabase
        .from("business_events")
        .upsert(
          {
            organization_id: job.organization_id,
            event_type: eventType,
            schema_version: 1,
            actor_user_id: null,
            payload: {
              ...eventPayload,
              _meridian_workflow_origin: {
                workflow_run_id: run.id,
                step_id: stepId,
              },
            },
            idempotency_key: `workflow:${run.id}:${stepId}`,
          },
          {
            onConflict: "organization_id,idempotency_key",
            ignoreDuplicates: true,
          },
        );

      if (eventError) throw new JobFailure(eventError.message, true);
      completedSteps.push({ id: stepId, type: "event.emit", status: "succeeded" });
      continue;
    }

    if (stepType === "task.create") {
      const taskPayload = isRecord(rawStep.payload) ? rawStep.payload : {};
      const title = typeof taskPayload.title === "string" ? taskPayload.title.trim() : "";
      if (!title || title.length > 240) {
        throw new JobFailure(`Workflow step ${stepId} has an invalid task title`, false);
      }
      const eventPayload = isRecord(inputSnapshot.payload) ? inputSnapshot.payload : {};
      const assigneeUserId = taskPayload.assign_to_lead_owner === true &&
        typeof eventPayload.owner_user_id === "string" ? eventPayload.owner_user_id : null;
      const customerId = taskPayload.use_event_customer === true &&
        typeof eventPayload.customer_id === "string" ? eventPayload.customer_id : null;
      const priority = ["low", "normal", "high", "urgent"].includes(String(taskPayload.priority))
        ? String(taskPayload.priority) : "normal";
      const { data: taskResult, error: taskError } = await supabase.rpc("create_workflow_task_action", {
        p_organization_id: job.organization_id,
        p_workflow_run_id: run.id,
        p_step_id: stepId,
        p_title: title,
        p_description: typeof taskPayload.description === "string" ? taskPayload.description.slice(0, 4000) : null,
        p_priority: priority,
        p_assignee_user_id: assigneeUserId,
        p_customer_id: customerId,
        p_due_at: null,
      });
      if (taskError || !isRecord(taskResult) || typeof taskResult.task_id !== "string") {
        throw new JobFailure(taskError?.message ?? "Task action did not return a task", true);
      }
      completedSteps.push({
        id: stepId,
        type: "task.create",
        status: "succeeded",
        task_id: taskResult.task_id,
        duplicate: taskResult.duplicate === true,
      });
      continue;
    }

    if (stepType === "approval.request") {
      const expiresSeconds = typeof rawStep.expires_in_seconds === "number"
        ? Math.min(2592000, Math.max(60, Math.floor(rawStep.expires_in_seconds)))
        : 86400;
      const actionPayload = isRecord(rawStep.payload) ? rawStep.payload : {};
      const actionType = typeof rawStep.action_type === "string" && rawStep.action_type.length > 0
        ? rawStep.action_type.slice(0, 120)
        : "workflow.approval";

      const { error: approvalInsertError } = await supabase
        .from("approvals")
        .upsert(
          {
            organization_id: job.organization_id,
            workflow_run_id: run.id,
            requested_by: null,
            action_type: actionType,
            action_payload: actionPayload,
            status: "pending",
            reason: typeof rawStep.reason === "string" ? rawStep.reason.slice(0, 2000) : null,
            expires_at: new Date(Date.now() + expiresSeconds * 1000).toISOString(),
            idempotency_key: `workflow:${run.id}:${stepId}`,
            step_index: index,
          },
          {
            onConflict: "organization_id,idempotency_key",
            ignoreDuplicates: true,
          },
        );

      if (approvalInsertError) throw new JobFailure(approvalInsertError.message, true);

      const { data: approval, error: approvalReadError } = await supabase
        .from("approvals")
        .select("id,status,expires_at")
        .eq("organization_id", job.organization_id)
        .eq("idempotency_key", `workflow:${run.id}:${stepId}`)
        .single();

      if (approvalReadError || !approval) {
        throw new JobFailure(approvalReadError?.message ?? "Approval record could not be loaded", true);
      }

      if (approval.status === "pending") {
        const waitingSnapshot = {
          ...snapshot,
          completed_steps: completedSteps,
          pending_approval_id: approval.id,
          waiting_step_index: index,
        };
        const { error: waitError } = await supabase
          .from("workflow_runs")
          .update({
            status: "waiting_approval",
            output_snapshot: waitingSnapshot,
            updated_at: new Date().toISOString(),
          })
          .eq("id", run.id)
          .eq("organization_id", job.organization_id)
          .eq("status", "running");

        if (waitError) throw new JobFailure(waitError.message, true);
        return {
          workflow_run_id: run.id,
          status: "waiting_approval",
          approval_id: approval.id,
          waiting_step_index: index,
        };
      }

      if (approval.status !== "approved") {
        throw new JobFailure(`Approval is ${approval.status}; workflow cannot continue`, false);
      }

      completedSteps.push({ id: stepId, type: "approval.request", status: "approved" });
      continue;
    }

    throw new JobFailure(`Unsupported workflow step type: ${String(stepType)}`, false);
  }

  const finishedAt = new Date().toISOString();
  const outputSnapshot = {
    workflow_version: workflowVersion,
    worker_id: workerId,
    completed_steps: completedSteps,
    completed_at: finishedAt,
    pending_approval_id: null,
    resume_from_step_index: null,
  };

  const { error: finishError } = await supabase
    .from("workflow_runs")
    .update({
      status: "succeeded",
      output_snapshot: outputSnapshot,
      last_error: null,
      finished_at: finishedAt,
      updated_at: finishedAt,
    })
    .eq("id", run.id)
    .eq("organization_id", job.organization_id)
    .eq("status", "running");

  if (finishError) throw new JobFailure(finishError.message, true);

  return {
    workflow_run_id: run.id,
    status: "succeeded",
    completed_steps: completedSteps.length,
  };
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Worker configuration is missing required Supabase environment variables.");
    return json({ error: "Worker is not configured" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const workerToken = request.headers.get("x-worker-token");
  const { data: authorized, error: authorizationError } = await supabase.rpc(
    "verify_worker_token",
    { p_token: workerToken },
  );

  if (authorizationError || authorized !== true) {
    return json({ error: "Unauthorized" }, 401);
  }

  const { data: expiredApprovals, error: expiryError } = await supabase.rpc("expire_workflow_approvals");
  if (expiryError) {
    console.error("Approval expiry sweep failed:", expiryError.message);
  } else if (typeof expiredApprovals === "number" && expiredApprovals > 0) {
    console.log("Expired workflow approvals:", expiredApprovals);
  }

  const workerId = crypto.randomUUID();
  const { data: jobs, error: claimError } = await supabase.rpc("claim_jobs", {
    p_worker_id: workerId,
    p_limit: 10,
    p_lease_seconds: 180,
  });

  if (claimError) {
    console.error("Queue claim failed:", claimError.message);
    return json({ error: "Unable to claim queued jobs" }, 500);
  }

  const counts = {
    claimed: (jobs ?? []).length,
    succeeded: 0,
    retry_scheduled: 0,
    dead_lettered: 0,
    lease_lost: 0,
  };

  for (const job of (jobs ?? []) as QueueJob[]) {
    try {
      let result: Record<string, unknown>;

      switch (job.job_type) {
        case "system.health_check":
          result = {
            status: "ok",
            processed_at: new Date().toISOString(),
            worker_id: workerId,
          };
          break;
        case "workflow.execute":
          result = await processWorkflowJob(supabase, job, workerId, false);
          break;
        case "workflow.resume":
          result = await processWorkflowJob(supabase, job, workerId, true);
          break;
        default:
          throw new JobFailure(`No registered handler for job type: ${job.job_type}`, false);
      }

      const { data: completed, error: completeError } = await supabase.rpc("complete_job", {
        p_job_id: job.id,
        p_worker_id: workerId,
        p_result: result,
      });

      if (completeError) throw new JobFailure(completeError.message, true);
      if (completed !== true) {
        counts.lease_lost += 1;
        continue;
      }
      counts.succeeded += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown worker error";
      const retryable = error instanceof JobFailure ? error.retryable : true;

      if (["workflow.execute", "workflow.resume"].includes(job.job_type) && !retryable) {
        await markWorkflowFailed(supabase, job, message);
      }

      const retryDelay = Math.min(3600, 15 * (2 ** Math.max(0, job.attempts - 1)));
      const { data: failureStatus, error: failureError } = await supabase.rpc("fail_job", {
        p_job_id: job.id,
        p_worker_id: workerId,
        p_error: message.slice(0, 2000),
        p_retryable: retryable,
        p_retry_delay_seconds: retryDelay,
      });

      if (failureError) {
        console.error("Could not persist job failure:", failureError.message);
        counts.lease_lost += 1;
      } else if (failureStatus === "retry_scheduled") {
        counts.retry_scheduled += 1;
      } else if (failureStatus === "dead_lettered") {
        counts.dead_lettered += 1;
      } else {
        counts.lease_lost += 1;
      }
    }
  }

  console.log("Queue batch completed", counts);
  return json({ worker_id: workerId, ...counts });
});
