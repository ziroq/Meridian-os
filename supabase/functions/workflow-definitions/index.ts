import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json; charset=utf-8" },
  });

type WorkflowStep = Record<string, unknown>;
type WorkflowDefinition = {
  trigger: { event_type?: string };
  steps: WorkflowStep[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateDefinition(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.trigger) || !Array.isArray(value.steps)) {
    return "definition must contain a trigger object and steps array";
  }
  if (value.steps.length > 25) return "workflow cannot contain more than 25 steps";
  const eventType = value.trigger.event_type;
  if (eventType !== undefined &&
      (typeof eventType !== "string" || !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(eventType))) {
    return "trigger.event_type is invalid";
  }
  const stepIds = new Set<string>();
  for (const [index, raw] of value.steps.entries()) {
    if (!isRecord(raw)) return `step ${index + 1} must be an object`;
    if (typeof raw.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(raw.id)) {
      return `step ${index + 1} has an invalid id`;
    }
    if (stepIds.has(raw.id)) return `step id "${raw.id}" is duplicated`;
    stepIds.add(raw.id);
    if (raw.type === "event.emit") {
      if (typeof raw.event_type !== "string" ||
          !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(raw.event_type)) {
        return `step ${index + 1} has an invalid event_type`;
      }
      if (raw.payload !== undefined && !isRecord(raw.payload)) {
        return `step ${index + 1} payload must be an object`;
      }
    } else if (raw.type === "task.create") {
      if (!isRecord(raw.payload) || typeof raw.payload.title !== "string" ||
          !raw.payload.title.trim() || raw.payload.title.length > 240) {
        return `step ${index + 1} requires a task title (1 to 240 characters)`;
      }
      if (raw.payload.description !== undefined &&
          (typeof raw.payload.description !== "string" || raw.payload.description.length > 4000)) {
        return `step ${index + 1} has an invalid task description`;
      }
      if (raw.payload.priority !== undefined &&
          !["low", "normal", "high", "urgent"].includes(String(raw.payload.priority))) {
        return `step ${index + 1} has an invalid task priority`;
      }
      if (raw.payload.assign_to_lead_owner !== undefined &&
          typeof raw.payload.assign_to_lead_owner !== "boolean") {
        return `step ${index + 1} has an invalid lead-owner assignment setting`;
      }
      if (raw.payload.use_event_customer !== undefined &&
          typeof raw.payload.use_event_customer !== "boolean") {
        return `step ${index + 1} has an invalid customer-link setting`;
      }
    } else if (raw.type === "approval.request") {
      if (raw.payload !== undefined && !isRecord(raw.payload)) {
        return `step ${index + 1} payload must be an object`;
      }
    } else {
      return `step ${index + 1} uses an unsupported action type`;
    }
  }
  return null;
}

type HandlerDependencies = {
  createClient: typeof createClient;
  env: { get(name: string): string | undefined };
};

export function createWorkflowDefinitionsHandler(
  dependencies: HandlerDependencies = { createClient, env: Deno.env },
) {
  const { createClient: makeClient, env } = dependencies;
  return async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!["GET", "POST", "PATCH"].includes(req.method)) {
    return json({ error: "method_not_allowed" }, 405);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return json({ error: "unauthorized" }, 401);

  const supabaseUrl = env.get("SUPABASE_URL");
  const anonKey = env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("workflow-definitions missing required Supabase environment");
    return json({ error: "server_configuration_error" }, 500);
  }

  const authClient = makeClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(match[1]);
  if (authError || !authData.user) return json({ error: "unauthorized" }, 401);
  const userId = authData.user.id;

  const admin = makeClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const url = new URL(req.url);
    const organizationId = url.searchParams.get("organization_id");
    if (!organizationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
      return json({ error: "valid_organization_id_required" }, 400);
    }

    const { data: membership, error: membershipError } = await admin
      .from("organization_memberships")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership) return json({ error: "forbidden" }, 403);

    if (req.method === "GET") {
      const [workflowResult, runResult, approvalResult, queueResult] = await Promise.all([
        admin.from("workflow_definitions")
          .select("id,organization_id,name,description,trigger_type,definition,is_enabled,version,created_at,updated_at")
          .eq("organization_id", organizationId).order("updated_at", { ascending: false }),
        admin.from("workflow_runs")
          .select("id,workflow_id,status,attempt_count,started_at,finished_at,last_error,input_snapshot,output_snapshot,created_at,updated_at")
          .eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(50),
        admin.from("approvals")
          .select("id,workflow_run_id,action_type,action_payload,status,reason,expires_at,decided_at,decision_note,step_index,created_at")
          .eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(50),
        admin.from("job_queue")
          .select("id,job_type,status,attempts,last_error,created_at,updated_at")
          .eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(25),
      ]);
      if (workflowResult.error) throw workflowResult.error;
      if (runResult.error) throw runResult.error;
      if (approvalResult.error) throw approvalResult.error;
      if (queueResult.error) throw queueResult.error;
      return json({
        workflows: workflowResult.data ?? [],
        runs: runResult.data ?? [],
        approvals: approvalResult.data ?? [],
        queue: queueResult.data ?? [],
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return json({ error: "workflow_management_requires_admin_or_owner" }, 403);
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!isRecord(parsed)) return json({ error: "request_body_must_be_object" }, 400);
      body = parsed;
    } catch {
      return json({ error: "invalid_json" }, 400);
    }

    if (req.method === "POST") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : null;
      const triggerType = body.trigger_type;
      const definition = body.definition as WorkflowDefinition;
      if (!name || name.length > 120) return json({ error: "name_must_be_1_to_120_characters" }, 400);
      if (description && description.length > 1000) return json({ error: "description_too_long" }, 400);
      if (!["event", "manual"].includes(String(triggerType))) return json({ error: "invalid_trigger_type" }, 400);
      const validationError = validateDefinition(definition);
      if (validationError) return json({ error: validationError }, 400);
      if (triggerType === "event" && !definition.trigger.event_type) {
        return json({ error: "event_trigger_requires_event_type" }, 400);
      }
      const { data, error } = await admin
        .from("workflow_definitions")
        .insert({
          organization_id: organizationId,
          name,
          description,
          trigger_type: triggerType,
          definition,
          is_enabled: body.is_enabled === true,
          version: 1,
          created_by: userId,
        })
        .select("id,organization_id,name,description,trigger_type,definition,is_enabled,version,created_at,updated_at")
        .single();
      if (error) throw error;
      return json({ workflow: data }, 201);
    }

    if (body.action === "approval.decide") {
      const approvalId = typeof body.approval_id === "string" ? body.approval_id : "";
      const decision = body.decision;
      if (!approvalId || !["approved", "rejected"].includes(String(decision))) {
        return json({ error: "approval_id_and_valid_decision_required" }, 400);
      }
      const { data, error } = await admin.rpc("decide_workflow_approval", {
        p_organization_id: organizationId,
        p_approval_id: approvalId,
        p_decision: decision,
        p_decision_note: typeof body.decision_note === "string" ? body.decision_note : null,
        p_actor_user_id: userId,
      });
      if (error) {
        const status = error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 409;
        return json({ error: error.message }, status);
      }
      return json({ approval: data });
    }

    const workflowId = typeof body.id === "string" ? body.id : "";
    const expectedVersion = body.expected_version;
    if (!workflowId || !Number.isInteger(expectedVersion) || Number(expectedVersion) < 1) {
      return json({ error: "id_and_expected_version_required" }, 400);
    }
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
        return json({ error: "name_must_be_1_to_120_characters" }, 400);
      }
      patch.name = body.name.trim();
    }
    if (body.description !== undefined) {
      if (body.description !== null && (typeof body.description !== "string" || body.description.length > 1000)) {
        return json({ error: "invalid_description" }, 400);
      }
      patch.description = body.description;
    }
    if (body.is_enabled !== undefined) {
      if (typeof body.is_enabled !== "boolean") return json({ error: "is_enabled_must_be_boolean" }, 400);
      patch.is_enabled = body.is_enabled;
    }
    if (body.definition !== undefined) {
      const validationError = validateDefinition(body.definition);
      if (validationError) return json({ error: validationError }, 400);
      patch.definition = body.definition;
    }
    if (body.trigger_type !== undefined) {
      if (!["event", "manual"].includes(String(body.trigger_type))) return json({ error: "invalid_trigger_type" }, 400);
      patch.trigger_type = body.trigger_type;
    }
    if (Object.keys(patch).length === 0) return json({ error: "no_mutable_fields_supplied" }, 400);

    const { data: current, error: readError } = await admin
      .from("workflow_definitions")
      .select("id,trigger_type,definition")
      .eq("id", workflowId)
      .eq("organization_id", organizationId)
      .eq("version", Number(expectedVersion))
      .maybeSingle();
    if (readError) throw readError;
    if (!current) return json({ error: "version_conflict_or_workflow_not_found" }, 409);

    const nextTriggerType = (patch.trigger_type ?? current.trigger_type) as string;
    const nextDefinition = (patch.definition ?? current.definition) as WorkflowDefinition;
    if (nextTriggerType === "event" && !nextDefinition?.trigger?.event_type) {
      return json({ error: "event_trigger_requires_event_type" }, 400);
    }

    const { data, error } = await admin
      .from("workflow_definitions")
      .update({ ...patch, version: Number(expectedVersion) + 1, updated_at: new Date().toISOString() })
      .eq("id", workflowId)
      .eq("organization_id", organizationId)
      .eq("version", Number(expectedVersion))
      .select("id,organization_id,name,description,trigger_type,definition,is_enabled,version,created_at,updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) return json({ error: "version_conflict_or_workflow_not_found" }, 409);
    return json({ workflow: data });
  } catch (error) {
    console.error("workflow-definitions request failed", error);
    return json({ error: "internal_error" }, 500);
  }
  };
}

if (import.meta.main) {
  Deno.serve(createWorkflowDefinitionsHandler());
}
