import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createWorkflowDefinitionsHandler } from "../supabase/functions/workflow-definitions/index.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
if (!url || !anonKey || !serviceKey) throw new Error("Missing local Supabase environment");

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const handler = createWorkflowDefinitionsHandler({
  createClient: createClient as never,
  env: { get: (name: string) => ({
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  }[name]) },
});

const suffix = crypto.randomUUID();
const password = `Local-Only-${crypto.randomUUID()}-Aa9!`;
const roles = ["owner", "admin", "member", "viewer", "outsider"] as const;
const users = new Map<string, { id: string; token: string }>();
let organizationId = "";
const definition = {
  trigger: { event_type: "lead.created" },
  steps: [{ id: "emit1", type: "event.emit", event_type: "lead.processed", payload: { source: "integration-test" } }],
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAIL: ${message}`);
}
async function request(role: typeof roles[number], method: string, body?: unknown, org = organizationId, tokenOverride?: string) {
  const token = tokenOverride ?? users.get(role)?.token;
  const response = await handler(new Request(`${url}/functions/v1/workflow-definitions?organization_id=${org}`, {
    method,
    headers: { authorization: token ? `Bearer ${token}` : "", "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }));
  return { response, body: await response.json() };
}

try {
  const { data: org, error: orgError } = await admin.from("organizations").insert({ name: `CI workflow auth ${suffix}` }).select("id").single();
  if (orgError) throw orgError;
  organizationId = org.id;

  for (const role of roles) {
    const email = `${role}-${suffix}@meridian.invalid`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const { data: session, error: signInError } = await createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).auth.signInWithPassword({ email, password });
    if (signInError || !session.session?.access_token) throw signInError ?? new Error(`No access token for ${role}`);
    users.set(role, { id: data.user.id, token: session.session.access_token });
  }

  for (const role of ["owner", "admin", "member", "viewer"] as const) {
    const { error } = await admin.from("organization_memberships").insert({
      organization_id: organizationId,
      user_id: users.get(role)!.id,
      role,
    });
    if (error) throw error;
  }

  let result = await request("owner", "POST", { name: "Owner-created workflow", trigger_type: "event", definition });
  assert(result.response.status === 201, `owner create expected 201, got ${result.response.status}`);
  const workflowId = result.body.workflow.id;
  assert(result.body.workflow.organization_id === organizationId, "created workflow must belong to requested organization");

  result = await request("admin", "POST", { name: "Admin-created workflow", trigger_type: "event", definition });
  assert(result.response.status === 201, `admin create expected 201, got ${result.response.status}`);

  result = await request("member", "GET");
  assert(result.response.status === 200 && result.body.workflows.length === 2, "member should read only organization workflows");

  result = await request("member", "POST", { name: "Member must not create", trigger_type: "event", definition });
  assert(result.response.status === 403, `member write expected 403, got ${result.response.status}`);

  result = await request("viewer", "PATCH", { id: workflowId, expected_version: 1, name: "Viewer must not update" });
  assert(result.response.status === 403, `viewer write expected 403, got ${result.response.status}`);

  result = await request("outsider", "GET");
  assert(result.response.status === 403, `non-member access expected 403, got ${result.response.status}`);

  result = await request("owner", "PATCH", { id: workflowId, expected_version: 1, name: "Owner updated workflow" });
  assert(result.response.status === 200 && result.body.workflow.version === 2, "owner update should increment version to 2");

  result = await request("owner", "PATCH", { id: workflowId, expected_version: 1, name: "Stale update" });
  assert(result.response.status === 409, `stale update expected 409, got ${result.response.status}`);

  result = await request("owner", "GET", undefined, organizationId, "invalid-token");
  assert(result.response.status === 401, `invalid token expected 401, got ${result.response.status}`);

  console.log("PASS: real local Supabase Auth + PostgREST workflow API integration");
  console.log("PASS: owner create/update; admin create; member read/write denial; viewer write denial; non-member denial; stale-version conflict; invalid-token rejection");
} finally {
  if (organizationId) await admin.from("organizations").delete().eq("id", organizationId);
  for (const user of users.values()) await admin.auth.admin.deleteUser(user.id);
}
