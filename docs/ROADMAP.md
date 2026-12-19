# Meridian Roadmap

Release principle: build a complete, evidence-backed slice at a time. Stage foundations are not the same as released business workflows. A module is operational only after its user journey, permissions, failure states and tests are complete.

## Stage 1 — Product specification and system design
- [x] Customer-to-cash product charter and five-engine boundaries
- [x] Initial customer and first commercial wedge defined
- [x] Shared tenant model, domain relationships and success principles documented
- [x] Architecture, trust boundaries, release waves and design decisions recorded
- [x] Claude-inspired warm editorial design system and type hierarchy documented

## Stage 2 — Engineering foundation
- [x] Existing React + TypeScript + Vite application retained
- [x] Tailwind design tokens and responsive application shell retained
- [x] Supabase JavaScript client added with a pinned version
- [x] Environment variable example and safe browser-key boundary documented
- [x] GitHub source control and Netlify target retained
- [ ] Local lockfile and repeatable CI build verification
- [x] Netlify production deployment configured and successful

## Stage 3 — Identity, organisations and multi-tenancy
- [x] Supabase Auth sign-up, sign-in and sign-out interface
- [x] Organisation/workspace creation and initial owner membership
- [x] Role vocabulary stored: owner, admin, member, viewer
- [x] RLS enabled across the public business schema
- [x] Organisation-scoped access policies and creator bootstrap policy
- [ ] Email confirmation/recovery QA and multi-user isolation test suite
- [ ] Invitation, role-management and membership administration workflow

## Stage 4 — Unified business data model
- [x] Organisations and memberships
- [x] Customers, leads, opportunities and communications
- [x] Catalog items, quotes and quote items
- [x] Projects, milestones and tasks
- [x] Invoices, invoice items, payments and payment allocations
- [x] Integration connections and import job records
- [x] Composite tenant foreign keys, constraints and query indexes
- [ ] CSV import validation and mapping workflow
- [ ] Payment allocation reconciliation workflow and data-retention controls

## Stage 5 — Event and workflow foundation
- [x] Versioned business event records and idempotency keys
- [x] Workflow definitions, runs and approval records
- [x] Durable job queue schema with attempts, schedule, lease and idempotency fields
- [x] Database audit history on domain record changes
- [x] Append-only client permissions for events and audit records
- [x] Worker safely claims, retries, completes and recovers queued jobs using lease ownership
- [x] Non-retryable and exhausted jobs are moved to a visible dead-letter state
- [x] Event-only workflow execution emits idempotent business events and records run outcomes
- [x] Owner/admin approval decisions, rejection/expiry handling and idempotent workflow resume
- [x] Approval/resume smoke test verifies pause → approve → resume → completion
- [ ] Full workflow state-transition coverage, tenant-isolation tests and operational monitoring

## Stage 6 — Demand engine
- [ ] Lead capture, source attribution, assignment and response tracking
- [ ] Follow-up reminders and lead lifecycle history

## Stage 7 — Revenue engine
- [ ] Opportunity pipeline, quotes, customer history and conversion reporting

## Stage 8 — Delivery engine
- [ ] Project templates, assignments, milestones, delivery evidence and delay detection

## Stage 9 — Cash recovery product
- [ ] CSV import for customers, invoices and payment records
- [ ] Overdue, partially paid and completed-but-unbilled detection
- [ ] Collection prioritisation and follow-up management
- [ ] Currency-aware outstanding balances and verified payment records
- [ ] Pilot with authorised business data

## Stage 10 — Intelligence and statistics
- [ ] Evidence-backed metrics, date ranges and exception reporting
- [ ] Revenue, cash collected and receivables kept as distinct measures

## Stage 11 — AI intelligence
- [ ] Evidence-linked exception diagnosis and prioritisation
- [ ] Explain uncertainty and never fabricate forecasts

## Stage 12 — Controlled execution
- [ ] Approved customer communications, task assignment and outcome verification
- [ ] Observe → Recommend → Prepare → Approved Execute → bounded autonomy

## Stage 13 — Platform administration
- [ ] Privileged internal console, usage, health, workflow and audit monitoring

## Stage 14 — Global readiness and launch
- [ ] Multi-currency, time zones, localisation, privacy, billing, backups and support
- [ ] Security, performance, recovery and production-readiness gates

## Current release boundary
The production frontend is deployed and the current CI build passes. Authentication, workspace creation, customer records and basic invoice recording/visibility are connected to the designated Supabase project. The Stage 5 queue worker is deployed and its direct synthetic smoke test and transactional queue tests pass; scheduled execution and full workflow handlers still require verification. Other engine navigation is a foundation status view, not a claim that those workflows are live. Meridian is not yet cleared for first-client production use.
