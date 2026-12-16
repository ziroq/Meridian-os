# Testing Strategy
## Test layers
Unit tests for domain rules/calculations/validation; integration tests for database/RLS/events/workflows/provider adapters; end-to-end customer journeys; security tests for tenant isolation/authorisation/secrets/webhooks; operational tests for retries, duplicate events, failed jobs, backups and restore.

## Mandatory scenarios
- Organisation A cannot read or mutate Organisation B data.
- Lead conversion preserves identity and does not create unintended duplicates.
- Missing response flag requires supporting evidence and configured timing.
- Creating a follow-up task does not prove a customer was contacted.
- Duplicate event delivery does not create duplicate project/payment.
- Transient job failures retry safely; permanent failures are visible.
- Invalid webhook signatures are rejected.
- Payment redirect alone never grants paid entitlements.
- Workflows cannot exceed permissions or approved spending/communication limits.
- Customer can export their data.
- Mobile, empty, loading and error states remain usable.

## Definition of Done
Acceptance criteria met; server-side authorisation; RLS/constraints reviewed; loading/empty/success/error states; tests pass; audit/log events; docs and feature register updated; mobile and desktop reviewed; no known critical security or data-integrity issue.

Use synthetic fixtures. Never present seeded demo numbers as live customer results.
