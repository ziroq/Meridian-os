import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync(new URL("../functions/workflow-definitions/index.ts", import.meta.url), "utf8");
const checks = [
  ["verifies caller identity with Supabase Auth", /authClient\.auth\.getUser\(match\[1\]\)/],
  ["requires organization membership", /from\("organization_memberships"\)[\s\S]*?\.eq\("organization_id", organizationId\)[\s\S]*?\.eq\("user_id", userId\)/],
  ["restricts workflow writes to owners and admins", /\["owner", "admin"\]\.includes\(membership\.role\)/],
  ["scopes workflow reads to the requested tenant", /from\("workflow_definitions"\)[\s\S]*?\.eq\("organization_id", organizationId\)/],
  ["uses optimistic concurrency for updates", /\.eq\("version", Number\(expectedVersion\)\)/],
  ["increments workflow version on update", /version: Number\(expectedVersion\) \+ 1/],
  ["limits action types to implemented actions", /raw\.type === "event\.emit"[\s\S]*?raw\.type === "approval\.request"/],
  ["caps workflow size", /value\.steps\.length > 25/],
  ["rejects duplicate workflow step IDs", /stepIds\.has\(raw\.id\)/],
  ["validates merged event-trigger configuration before writing", /const nextTriggerType[\s\S]*?if \(nextTriggerType === "event"[\s\S]*?const \{ data, error \} = await admin[\s\S]*?\.update\(/],
  ["keeps service-role access server-side through injected environment", /serviceRoleKey = env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)/],
  ["validates task action payloads", /raw\.type === "task\.create"[\s\S]*?invalid task priority/.test(source)],
  ["returns tenant-scoped run history and approvals", /from\("workflow_runs"\)[\s\S]*?from\("approvals"\)/.test(source)],
  ["routes approval decisions through the guarded database function", /decide_workflow_approval[\s\S]*?p_actor_user_id: userId/.test(source)],
];
for (const [label, pattern] of checks) {
  assert.match(source, pattern, label);
  process.stdout.write(`PASS ${label}\n`);
}
