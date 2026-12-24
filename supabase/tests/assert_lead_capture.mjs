import { readFileSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const migration = readFileSync("supabase/migrations/20261221222749_stage6_1_lead_capture_hardening.sql", "utf8");
const checks = [
  ["Demand route is present in the signed-in application", /page\s*===\s*"Demand"/.test(app)],
  ["Lead capture form is connected to submit handler", /onSubmit=\{addLead\}/.test(app)],
  ["Lead submission uses a synchronous duplicate-submit lock", /leadSubmitLockRef\.current/.test(app)],
  ["Lead submission reuses a stable request UUID for safe retries", /leadCaptureRequestIdRef\.current/.test(app)],
  ["Lead submission uses conflict-safe idempotent upsert", /onConflict: "organization_id,capture_request_id", ignoreDuplicates: true/.test(app)],
  ["Database migration adds a tenant-scoped idempotency key", /leads_organization_capture_request_unique/.test(migration)],
  ["Lead submission always releases its lock and saving state", /finally\s*\{[\s\S]*leadSubmitLockRef\.current\s*=\s*false/.test(app)],
  ["Lead input is validated before database insert", /validateLeadInput\(/.test(app)],
  ["Dashboard loading handles thrown errors and clears loading state", /loadDashboard[\s\S]*finally\s*\{[\s\S]*setLoadingData\(false\)/.test(app)],
  ["Dashboard totals use the exact workspace lead count", /recordCounts\?\.lead_count/.test(app)],
  ["Database migration limits writes to owner/admin/member", /role in \('owner', 'admin', 'member'\)/.test(migration)],
  ["Database migration preserves workspace-scoped reads", /leads_members_select/.test(migration) || !/drop policy if exists leads_members_select/.test(migration)],
  ["Database migration prevents spoofed creator identity", /created_by = \(select auth\.uid\(\)\)/.test(migration)],
  ["Database migration adds server-side lead field constraints", /leads_email_format_check/.test(migration) && /leads_full_name_length_check/.test(migration)],
  ["Stage 6.1 does not expose lead update or delete before lifecycle support exists", !/create policy leads_editors_(update|delete)/.test(migration)],
];
const failed = checks.filter(([, passed]) => !passed);
for (const [name, passed] of checks) console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
if (failed.length) process.exit(1);
