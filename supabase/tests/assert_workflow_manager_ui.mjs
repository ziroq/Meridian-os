import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync(new URL("../../src/components/WorkflowManager.tsx", import.meta.url), "utf8");
const checks = [
  ["uses a visual workflow editor instead of a raw JSON textarea", !/<textarea[^>]*definitionText|Workflow definition \(JSON\)/.test(source)],
  ["offers the supported lead-created trigger", /value: "lead\.created"/.test(source)],
  ["supports event emission steps", /type === "event\.emit"/.test(source)],
  ["supports approval request steps", /type === "approval\.request"/.test(source)],
  ["limits workflow size to 25 steps", /steps\.length > 25/.test(source) && /steps\.length >= 25/.test(source)],
  ["restricts UI mutations to owners and admins", /role === "owner" \|\| role === "admin"/.test(source)],
  ["uses expected workflow versions for updates", /expected_version: workflow\.version/.test(source) && /expected_version: editingWorkflow\.version/.test(source)],
  ["keeps newly created workflows disabled", /is_enabled: false/.test(source)],
  ["keeps edited workflows disabled pending review", /is_enabled: false/.test(source)],
  ["supports duplicate workflow creation", /formMode === "duplicate"/.test(source)],
  ["surfaces loading, error and empty states", /Loading workflows/.test(source) && /role="alert"/.test(source) && /No workflows yet/.test(source)],
  ["supports real task creation steps", /task\.create/.test(source) && /Task title/.test(source)],
  ["shows approval inbox and decisions", /Approval inbox/.test(source) && /decideApproval/.test(source)],
  ["shows workflow execution history", /Recent workflow runs/.test(source) && /run\.last_error/.test(source)],
  ["shows queue health and failures", /Queue health/.test(source) && /job\.status\s*===\s*"failed"/.test(source)],
];
for (const [label, passed] of checks) {
  assert.equal(passed, true, label);
  process.stdout.write(`PASS ${label}\n`);
}
