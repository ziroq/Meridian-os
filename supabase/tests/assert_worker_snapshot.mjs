import { readFileSync } from "node:fs";

const source = readFileSync("supabase/functions/process-jobs/index.ts", "utf8");
const checks = [
  ["run query loads input_snapshot", /select\("id, organization_id, workflow_id, status, attempt_count, started_at, input_snapshot, output_snapshot"\)/],
  ["worker reads workflow_version from input_snapshot", /inputSnapshot\.workflow_version/],
  ["worker reads workflow_definition from input_snapshot", /inputSnapshot\.workflow_definition/],
  ["worker does not query mutable workflow_definitions", !source.includes('.from("workflow_definitions")')],
  ["workflow-emitted events carry recursion marker", /_meridian_workflow_origin/],
  ["worker executes task.create through the idempotent database function", /stepType === "task\.create"[\s\S]*?create_workflow_task_action/.test(source)],
  ["worker records task identifiers in completed steps", /task_id: taskResult\.task_id/.test(source)],
  ["worker expires overdue approvals on each cycle", /expire_workflow_approvals/],
];

const failed = checks.filter(([, test]) => typeof test === "boolean" ? !test : !test.test(source));
for (const [name] of checks) {
  console.log(`${failed.some(([failedName]) => failedName === name) ? "FAIL" : "PASS"} ${name}`);
}
if (failed.length) process.exit(1);
