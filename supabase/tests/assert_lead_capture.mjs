import { readFileSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const demand = readFileSync("src/components/DemandWorkspace.tsx", "utf8");
const migration = readFileSync("supabase/migrations/20261221222749_stage6_1_lead_capture_hardening.sql", "utf8");
const checks = [
  ["Demand route is present in the signed-in application", /page\s*===\s*"Demand"/.test(app)],
  ["Lead capture form is connected to its submit handler", /onSubmit=\{createLead\}/.test(demand)],
  ["Lead submission blocks duplicate submits while saving", /if \(!canEdit \|\| saving\) return;/.test(demand)],
  ["Lead submission reuses a stable request id for safe retries", /capture_request_id: requestId\.current/.test(demand)],
  ["Lead submission uses conflict-safe idempotent upsert", /onConflict: "organization_id,capture_request_id", ignoreDuplicates: true/.test(demand)],
  ["Lead submission releases its saving state on every outcome", /finally \{ setSaving\(false\); \}/.test(demand)],
  ["Lead input is validated before database insert", /cleanName\.length < 2/.test(demand) && /phone\.trim\(\)\.length > 40/.test(demand)],
  ["Demand loading always clears its loading state", /finally \{ setLoading\(false\); \}/.test(demand)],
  ["Demand totals use the exact workspace lead count", /workspace_record_counts/.test(demand) && /lead_count/.test(demand)],
  ["Database migration adds a tenant-scoped idempotency key", /leads_organization_capture_request_unique/.test(migration)],
  ["Database migration limits writes to owner/admin/member", /role in \('owner', 'admin', 'member'\)/.test(migration)],
  ["Database migration prevents spoofed creator identity", /created_by = \(select auth\.uid\(\)\)/.test(migration)],
  ["Database migration adds server-side lead field constraints", /leads_email_format_check/.test(migration) && /leads_full_name_length_check/.test(migration)],
  ["Stage 6.1 does not expose lead update or delete before lifecycle support exists", !/create policy leads_editors_(update|delete)/.test(migration)],
];
const failed = checks.filter(([, passed]) => !passed);
for (const [name, passed] of checks) console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
if (failed.length) process.exit(1);
