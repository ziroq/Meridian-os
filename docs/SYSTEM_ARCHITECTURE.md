# System Architecture
## Objective
A secure multi-tenant platform where five engines share business entities, events, workflows, integrations and evidence.

## Layers
1. Experience: responsive React application and accessible components.
2. Application/API: authenticated server-side operations and validation.
3. Domain: demand, revenue, operations, cash, intelligence modules.
4. Execution: persisted workflows, durable jobs, schedules, retries and approvals.
5. Integrations: provider adapters, OAuth, webhooks, sync cursors and rate limits.
6. Data: PostgreSQL, tenant ownership, audit history and object storage if needed.
7. Observability: structured logs, errors, job status, metrics and alerts.

## Shared lifecycle
Organisation -> memberships -> companies/contacts -> leads/opportunities -> conversations/activities -> proposals/contracts/orders -> projects/tasks/deliverables -> invoices/payments -> renewals/referrals. Preserve customer identity as a lead converts.

## Domain events
Examples: lead.received, lead.response_due, lead.response_overdue, proposal.sent, opportunity.won, project.created, milestone.overdue, deliverable.approved, invoice.issued, payment.received, renewal.approaching. Each event needs ID, organisation ID, type, schema version, timestamp, actor/source, entity reference and correlation ID. Avoid secrets and unnecessary personal data in event payloads.

## Workflow requirements
Persist definitions, versions and executions. Validate permissions server-side. Use idempotency keys. Retry transient failures with bounded backoff; expose permanent failures. Distinguish recommended, attempted, completed, externally confirmed and outcome-verified. Require approval by default for external messages, ad spend, refunds and financial changes. Support cancellation and human intervention.

## Integration pattern
Provider adapters isolate API-specific logic. Track scopes, credential state, health, sync cursor, rate limits and last successful sync. Verify webhook signatures where supported, deduplicate and process asynchronously.

## Initial stack
React + TypeScript + Vite; Tailwind + shadcn/ui + Lucide; Supabase PostgreSQL/Auth/Edge Functions/RLS; GitHub and GitHub Actions; Netlify hosting. Begin as a modular monolith. Recheck provider free-tier quotas and production suitability.

## Constraints
Never trust browser role checks or payment redirects. Never expose service-role keys or provider secrets client-side. Use migrations. Validate external input. Avoid microservices until measurable requirements justify them. Use synthetic data during development.
