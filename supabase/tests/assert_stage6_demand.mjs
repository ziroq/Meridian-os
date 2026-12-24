import { readFileSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const demand = readFileSync("src/components/DemandWorkspace.tsx", "utf8");
const migration = readFileSync("supabase/migrations/20261221223902_stage6_demand_lifecycle_and_activity.sql", "utf8");
const checks = [
  ["Signed-in Demand route renders the operational workspace", /<DemandWorkspace client=\{supabase!\} workspace=\{workspace\} session=\{session\}/.test(app)],
  ["Demand workspace reads real tenant-scoped lead records", /from\("leads"\)[\s\S]*eq\("organization_id", workspace\.id\)/.test(demand)],
  ["Demand workspace exposes source attribution detail", /source_detail/.test(demand)],
  ["Lead status and qualification can be updated", /status: editStatus/.test(demand)],
  ["Lead ownership is assignable to a workspace member", /owner_user_id: editOwner/.test(demand) && /organization_memberships/.test(demand)],
  ["Follow-up reminders are persisted and surfaced", /next_follow_up_at/.test(demand) && /Follow-up queue/.test(demand)],
  ["Contact history is recorded as communications", /from\("communications"\)\.insert/.test(demand)],
  ["Interaction logging explicitly does not claim to send messages", /It does not send email, SMS or other messages/.test(demand)],
  ["Viewers are presented with read-only access", /Viewer access: read-only/.test(demand)],
  ["Database allows editor lead lifecycle updates", /create policy leads_editors_update/.test(migration)],
  ["Lead assignments are constrained to workspace members", /membership\.user_id = leads\.owner_user_id/.test(migration)],
  ["Lead tenant and creator identity are immutable", /prevent_lead_identity_change/.test(migration)],
  ["Contact history writes require an editor and authenticated creator", /communications_editors_insert/.test(migration) && /created_by = \(select auth\.uid\(\)\)/.test(migration)],
  ["Contact history remains append-only", !/create policy communications_.*(update|delete)/.test(migration)],
];
const failed = checks.filter(([, passed]) => !passed);
for (const [name, passed] of checks) console.log((passed ? "PASS " : "FAIL ") + name);
if (failed.length) process.exit(1);
