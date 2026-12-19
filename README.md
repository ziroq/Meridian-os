# Meridian
## The Business Execution OS

Meridian is a multi-tenant Business Execution OS connecting demand, revenue and customers, delivery, cash, and business intelligence through a shared business data model and controlled execution layer.

**Current phase:** Pre-release engineering foundation  
**Current roadmap stage:** Stage 5 — Event & Workflow Foundation  
**Current workstream:** Stage 5.1 — Event production and dispatch  
**Initial customer focus:** Small digital, marketing and web-design agencies  
**Commercial model:** Useful free tier with scalable paid subscriptions  
**Name:** Meridian is a working name pending clearance.

## Product principles

- One shared tenant-safe business data model, event system and workflow engine.
- Evidence-based status; never invent outcomes, metrics or integrations.
- Human approval for consequential actions.
- Server-side authorisation and PostgreSQL row-level security.
- Premium, restrained, accessible and responsive interface.
- Real backend capability before a feature is presented as operational.
- Free-tier-first development; upgrade when customer value and usage justify it.

## Five operating engines

1. Demand generation.
2. Customer acquisition, revenue conversion and retention.
3. Delivery and operations.
4. Cash and payments.
5. Business intelligence and control.

## Technology

React, TypeScript, Vite, Tailwind, Supabase PostgreSQL/Auth/Edge Functions, GitHub and Netlify.

The active Supabase project is `csprkdsiqbgvcuuiezsb` (Meridian, eu-west-1). Do not use the similarly named duplicate project in the other connected account. Never commit service-role keys, worker tokens or provider secrets.

## Verified implementation snapshot — 2026-12-19

- The web app has authentication, workspace creation/selection, customer records, basic invoice recording/visibility, dashboard summaries and audit activity.
- The database contains the shared tenant-scoped business model and Stage 5 event/workflow/queue/approval tables.
- The deployed `process-jobs` Edge Function is active at version 6. A scheduled worker invokes it every minute. It supports health checks, workflow execution/resume, event emission and approval requests, with durable queue claim/completion/failure and retry primitives.
- The inspected frontend does not yet publish business events when customers or invoices are created. Audit-log triggers record row changes but are not a substitute for domain-event publication.
- Workflow management, event-to-workflow dispatch, condition evaluation, business action handlers, monitoring UI and end-to-end Stage 5 validation remain incomplete.
- User-tested signup confirmation email delivery worked, but the message landed in spam; inbox placement and full authentication lifecycle QA remain open.

These are engineering foundations, not a claim that Meridian is production-ready or that all five engines are operational.

## Current priority

Complete Stage 5 before moving to Stage 6:

1. Publish tenant-scoped domain events atomically with business operations.
2. Match events to enabled workflows and enqueue idempotent jobs.
3. Add a safe typed action registry (starting with task creation and assignment).
4. Verify retries, leases, dead-letter handling, approval permissions and recovery.
5. Deliver workflow/approval/monitoring interfaces only when their backend capabilities are real.
6. Pass the lead-created → event → workflow → task-created end-to-end test.

## Documentation and handoff

- [Engineering progress log and next-chat handoff](docs/PROGRESS_LOG.md) — authoritative current status, verified facts, remaining work, acceptance criteria and exact next actions.
- [Roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database foundation](docs/DATABASE.md)
- [Feature register](docs/FEATURE_REGISTER.md)
- [Security](docs/SECURITY.md)
- [Testing plan](docs/TESTING.md)
- [Integration register](docs/INTEGRATION_REGISTER.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Product charter](docs/PRODUCT_CHARTER.md)

## Important migration warning

The live Supabase project reports 17 applied migrations, while the repository currently contains only two SQL migration files. The checked-in migrations are therefore not yet a complete reproducible database baseline. Reconcile and commit the authoritative migration history before relying on a clean-environment database rebuild. See the progress log for the exact discrepancy and safe next steps.

## Release standard

A feature is not complete because a page exists, a table exists, code deploys, or a button responds. It is complete only when the real user journey, tenant permissions, persistence, failure states, observability and automated/manual acceptance tests have been verified.
