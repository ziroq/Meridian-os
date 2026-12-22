// Stage 5.2 live authenticated smoke test.
// Run only against a dedicated test organization. The created workflow is retained
// but explicitly left disabled because the API does not expose deletion.
// Test passwords are read locally and exchanged for short-lived access tokens;
// never commit them or paste them into chat.
const required = [
  "SUPABASE_URL", "SUPABASE_ANON_KEY", "MERIDIAN_TEST_ORGANIZATION_ID",
  "MERIDIAN_TEST_OWNER_EMAIL", "MERIDIAN_TEST_OWNER_PASSWORD",
  "MERIDIAN_TEST_MEMBER_EMAIL", "MERIDIAN_TEST_MEMBER_PASSWORD",
  "MERIDIAN_TEST_VIEWER_EMAIL", "MERIDIAN_TEST_VIEWER_PASSWORD",
  "MERIDIAN_TEST_NONMEMBER_EMAIL", "MERIDIAN_TEST_NONMEMBER_PASSWORD",
];
for (const key of required) {
  if (!Deno.env.get(key)) throw new Error(`Missing required environment variable: ${key}`);
}
if (Deno.env.get("MERIDIAN_ALLOW_TEST_WORKFLOW_CREATE") !== "true") {
  throw new Error("Set MERIDIAN_ALLOW_TEST_WORKFLOW_CREATE=true only after confirming this is a dedicated test organization.");
}

const baseUrl = Deno.env.get("SUPABASE_URL")!.replace(/\/$/, "");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const organizationId = Deno.env.get("MERIDIAN_TEST_ORGANIZATION_ID")!;
const endpoint = `${baseUrl}/functions/v1/workflow-definitions?organization_id=${organizationId}`;

async function signIn(role: string): Promise<string> {
  const prefix = `MERIDIAN_TEST_${role.toUpperCase()}`;
  const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "content-type": "application/json" },
    body: JSON.stringify({
      email: Deno.env.get(`${prefix}_EMAIL`),
      password: Deno.env.get(`${prefix}_PASSWORD`),
    }),
  });
  const raw = await response.text();
  let data: { access_token?: string; msg?: string; message?: string } = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* report status below */ }
  if (!response.ok || !data.access_token) {
    throw new Error(`${role} sign-in failed (HTTP ${response.status}): ${data.msg ?? data.message ?? raw}`);
  }
  return data.access_token;
}

const tokens = {
  owner: await signIn("owner"),
  member: await signIn("member"),
  viewer: await signIn("viewer"),
  nonmember: await signIn("nonmember"),
};

async function request(role: keyof typeof tokens, method: string, body?: unknown) {
  const response = await fetch(endpoint, {
    method,
    headers: { apikey: anonKey, authorization: `Bearer ${tokens[role]}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  let data: Record<string, unknown> = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* preserve raw response below */ }
  return { status: response.status, data, raw };
}

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
  console.log(`PASS ${message}`);
}

const ownerList = await request("owner", "GET");
assert(ownerList.status === 200 && Array.isArray(ownerList.data.workflows), "owner can list workflows");

const name = `Stage 5.2 live acceptance ${new Date().toISOString()}`;
const created = await request("owner", "POST", {
  name,
  description: "Temporary acceptance-test workflow; intentionally disabled.",
  trigger_type: "event",
  is_enabled: false,
  definition: {
    trigger: { event_type: "meridian.acceptance_test" },
    steps: [{
      id: "acceptance_emit", type: "event.emit",
      event_type: "meridian.acceptance_test.completed",
      payload: { source: "stage5-2-live-smoke" },
    }],
  },
});
assert(created.status === 201 && !!(created.data.workflow as Record<string, unknown> | undefined)?.id,
  `owner can create a disabled workflow (HTTP ${created.status}: ${created.raw})`);
const workflow = created.data.workflow as Record<string, unknown>;
const workflowId = String(workflow.id);
let version = Number(workflow.version);
assert(workflow.is_enabled === false && version === 1, "new workflow starts disabled at version 1");

const memberList = await request("member", "GET");
assert(memberList.status === 200, "member can read workflows");
const memberPatch = await request("member", "PATCH", { id: workflowId, expected_version: version, is_enabled: true });
assert(memberPatch.status === 403, "member cannot update workflows");
const memberCreate = await request("member", "POST", {
  name: "Must be rejected", trigger_type: "event",
  definition: { trigger: { event_type: "meridian.acceptance_test" }, steps: [] },
});
assert(memberCreate.status === 403, "member cannot create workflows");

const viewerPatch = await request("viewer", "PATCH", { id: workflowId, expected_version: version, is_enabled: true });
assert(viewerPatch.status === 403, "viewer cannot update workflows");

const outsiderList = await request("nonmember", "GET");
assert(outsiderList.status === 403, "non-member cannot read another organization");

const updated = await request("owner", "PATCH", {
  id: workflowId, expected_version: version,
  name: `${name} — verified`, is_enabled: false,
});
assert(updated.status === 200, `owner can update workflow (HTTP ${updated.status}: ${updated.raw})`);
const updatedWorkflow = updated.data.workflow as Record<string, unknown>;
version = Number(updatedWorkflow.version);
assert(version === 2 && updatedWorkflow.is_enabled === false, "owner update increments version and leaves workflow disabled");

const stale = await request("owner", "PATCH", { id: workflowId, expected_version: 1, name: "stale update" });
assert(stale.status === 409, "stale version is rejected with HTTP 409");

console.log(`COMPLETE workflow_id=${workflowId}; final_version=${version}; enabled=false`);
