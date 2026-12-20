// Production-only Stage 5.2 acceptance runner.
// Requires a dedicated, empty QA organization. Creates temporary Auth users and
// memberships, exercises the deployed Edge Function, then removes its test rows/users.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const organizationId = Deno.env.get("MERIDIAN_QA_ORGANIZATION_ID");
const confirmation = Deno.env.get("MERIDIAN_PRODUCTION_ACCEPTANCE_CONFIRM");

if (confirmation !== "RUN_STAGE_5_2_PRODUCTION_ACCEPTANCE") {
  throw new Error("Refusing to run: explicit production acceptance confirmation is required.");
}
if (!url || !anonKey || !serviceKey || !organizationId) {
  throw new Error("Missing SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, or MERIDIAN_QA_ORGANIZATION_ID.");
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
  throw new Error("SUPABASE_URL must be a hosted Supabase project URL.");
}
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
  throw new Error("MERIDIAN_QA_ORGANIZATION_ID must be a UUID.");
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const endpoint = `${url}/functions/v1/workflow-definitions?organization_id=${organizationId}`;
const suffix = crypto.randomUUID();
const password = `Mrdn-QA-${crypto.randomUUID()}-Aa9!`;
const roles = ["owner", "admin", "member", "viewer", "outsider"] as const;
type Role = typeof roles[number];
const users = new Map<Role, { id: string; token: string }>();
const createdWorkflowIds: string[] = [];
const definition = {
  trigger: { event_type: "meridian.acceptance_test" },
  steps: [{ id: "qa_emit", type: "event.emit", event_type: "meridian.acceptance_test.completed", payload: { source: "production-acceptance" } }],
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
}

async function request(role: Role, method: string, body?: unknown) {
  const token = users.get(role)?.token;
  if (!token) throw new Error(`Missing token for ${role}`);
  const response = await fetch(endpoint, {
    method,
    headers: { apikey: anonKey!, authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  let data: Record<string, any> = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* retain status for assertion */ }
  return { status: response.status, data, raw };
}

try {
  const { data: org, error: orgError } = await admin.from("organizations")
    .select("id,name").eq("id", organizationId).maybeSingle();
  if (orgError) throw orgError;
  if (!org) throw new Error("QA organization does not exist.");
  console.log(`Target QA organization: ${org.name} (${org.id})`);

  for (const role of roles) {
    const email = `stage5-2-${role}-${suffix}@meridian.invalid`;
    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { purpose: "temporary_stage5_2_acceptance" },
    });
    if (error || !data.user) throw error ?? new Error(`Could not create temporary ${role} user`);
    users.set(role, { id: data.user.id, token: "" });
    const { data: session, error: signInError } = await publicClient.auth.signInWithPassword({ email, password });
    if (signInError || !session.session?.access_token) throw signInError ?? new Error(`No access token for ${role}`);
    users.set(role, { id: data.user.id, token: session.session.access_token });
  }

  for (const role of ["owner", "admin", "member", "viewer"] as const) {
    const { error } = await admin.from("organization_memberships").insert({
      organization_id: organizationId, user_id: users.get(role)!.id, role,
    });
    if (error) throw error;
  }

  let result = await request("owner", "GET");
  assert(result.status === 200 && Array.isArray(result.data.workflows), "owner can list workflows");

  result = await request("owner", "POST", {
    name: `Stage 5.2 production QA ${suffix}`, description: "Temporary disabled acceptance workflow.",
    trigger_type: "event", is_enabled: false, definition,
  });
  // Register any returned ID for cleanup before asserting the response contract.
  if (typeof result.data.workflow?.id === "string") {
    createdWorkflowIds.push(result.data.workflow.id);
  }
  assert(result.status === 201 && typeof result.data.workflow?.id === "string", `owner can create workflow (HTTP ${result.status})`);
  const workflowId = String(result.data.workflow.id);
  assert(result.data.workflow.is_enabled === false && result.data.workflow.version === 1, "created workflow is disabled at version 1");

  result = await request("admin", "POST", {
    name: `Stage 5.2 admin QA ${suffix}`, trigger_type: "event", is_enabled: false, definition,
  });
  // Register any returned ID for cleanup before asserting the response contract.
  if (typeof result.data.workflow?.id === "string") {
    createdWorkflowIds.push(result.data.workflow.id);
  }
  assert(result.status === 201 && typeof result.data.workflow?.id === "string", `admin can create workflow (HTTP ${result.status})`);

  result = await request("member", "GET");
  assert(result.status === 200 && result.data.workflows.some((w: any) => w.id === workflowId), "member can read workflows in own organization");

  result = await request("member", "POST", { name: "Forbidden member workflow", trigger_type: "event", definition });
  assert(result.status === 403, `member cannot create workflows (HTTP ${result.status})`);

  result = await request("member", "PATCH", { id: workflowId, expected_version: 1, name: "Forbidden member update" });
  assert(result.status === 403, `member cannot update workflows (HTTP ${result.status})`);

  result = await request("viewer", "PATCH", { id: workflowId, expected_version: 1, name: "Forbidden viewer update" });
  assert(result.status === 403, `viewer cannot update workflows (HTTP ${result.status})`);

  result = await request("outsider", "GET");
  assert(result.status === 403, `non-member cannot access QA organization (HTTP ${result.status})`);

  result = await request("owner", "PATCH", { id: workflowId, expected_version: 1, name: "Stage 5.2 production QA updated" });
  assert(result.status === 200 && result.data.workflow?.version === 2, "owner update succeeds and increments version");

  result = await request("owner", "PATCH", { id: workflowId, expected_version: 1, name: "Stale update" });
  assert(result.status === 409, `stale version is rejected (HTTP ${result.status})`);

  const invalid = await fetch(endpoint, {
    method: "GET", headers: { apikey: anonKey!, authorization: "Bearer invalid-stage5-token" },
  });
  assert(invalid.status === 401, `invalid token is rejected (HTTP ${invalid.status})`);

  console.log("RESULT: ALL PRODUCTION ACCEPTANCE CHECKS PASSED");
} finally {
  for (const id of createdWorkflowIds) {
    const { error } = await admin.from("workflow_definitions").delete()
      .eq("id", id).eq("organization_id", organizationId);
    if (error) console.error(`CLEANUP WARNING: workflow ${id}:`, error.message);
  }
  for (const role of roles) {
    const user = users.get(role);
    if (!user) continue;
    const { error: membershipError } = await admin.from("organization_memberships").delete()
      .eq("organization_id", organizationId).eq("user_id", user.id);
    if (membershipError) console.error(`CLEANUP WARNING: ${role} membership:`, membershipError.message);
    const { error: userError } = await admin.auth.admin.deleteUser(user.id);
    if (userError) console.error(`CLEANUP WARNING: ${role} Auth user:`, userError.message);
  }
}
