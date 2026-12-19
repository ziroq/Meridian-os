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
        default:
          // Unknown job types are never executed. They are made visible in the
          // dead-letter state until an explicit, reviewed handler is added.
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
