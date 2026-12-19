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
  supabase: ReturnType<typeof createClient>,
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
  supabase: ReturnType<typeof createClient>,
  job: QueueJob,
  workerId: string,
) {
  const runId = job.payload?.workflow_run_id;
  if (typeof runId !== "string") {
    throw new JobFailure("workflow.execute requires workflow_run_id", false);
  }

  const { data: run, error: runError } = await supabase
    .from("workflow_runs")
    .select("id, organization_id, workflow_id, status, attempt_count, started_at")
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

  const startedAt = run.started_at ?? new Date().toISOString();
  const { error: startError } = await supabase
    .from("workflow_runs")
    .update({
      status: "running",
      started_at: startedAt,
      attempt_count: run.attempt_count + 1,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", run.id)
    .eq("organization_id", job.organization_id);

  if (startError) throw new JobFailure(startError.message, true);

  const { data: workflow, error: workflowError } = await supabase
    .from("workflow_definitions")
    .select("id, organization_id, definition, is_enabled, version")
    .eq("id", run.workflow_id)
    .eq("organization_id", job.organization_id)
    .maybeSingle();

  if (workflowError) throw new JobFailure(workflowError.message, true);
  if (!workflow) throw new JobFailure("Workflow definition was not found", false);
  if (!workflow.is_enabled) throw new JobFailure("Workflow is disabled", false);
  if (workflow.version !== 1) {
    throw new JobFailure(`Unsupported workflow version: ${workflow.version}`, false);
  }

  const definition = isRecord(workflow.definition) ? workflow.definition : {};
  const steps = Array.isArray(definition.steps) ? definition.steps : [];
  if (steps.length > 25) throw new JobFailure("Workflow exceeds the 25-step execution limit", false);

  const completedSteps: Array<{ id: string; type: string; status: string }> = [];

  for (const rawStep of steps) {
    if (!isRecord(rawStep)) throw new JobFailure("Workflow contains an invalid step", false);

    const stepId = rawStep.id;
    const stepType = rawStep.type;
    if (typeof stepId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(stepId)) {
      throw new JobFailure("Workflow step has an invalid id", false);
    }
    if (stepType !== "event.emit") {
      throw new JobFailure(`Unsupported workflow step type: ${String(stepType)}`, false);
    }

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
          payload: eventPayload,
          idempotency_key: `workflow:${run.id}:${stepId}`,
        },
        {
          onConflict: "organization_id,idempotency_key",
          ignoreDuplicates: true,
        },
      );

    if (eventError) throw new JobFailure(eventError.message, true);
    completedSteps.push({ id: stepId, type: "event.emit", status: "succeeded" });
  }

  const finishedAt = new Date().toISOString();
  const outputSnapshot = {
    workflow_version: workflow.version,
    worker_id: workerId,
    completed_steps: completedSteps,
    completed_at: finishedAt,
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
          result = await processWorkflowJob(supabase, job, workerId);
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

      if (job.job_type === "workflow.execute" && !retryable) {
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
