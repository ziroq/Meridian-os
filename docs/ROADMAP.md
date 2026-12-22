# Meridian Roadmap

Release principle: build a complete, evidence-backed slice at a time. Stage foundations are not the same as released business workflows. A module is operational only after its user journey, permissions, failure states and tests are complete.

## Stage 1 — Product specification and system design
- [x] Customer-to-cash product charter and five-engine boundaries
- [x] Initial customer and first commercial wedge defined
- [x] Shared tenant model, domain relationships and success principles documented
- [x] Architecture, trust boundaries, release waves and design decisions recorded
- [x] Claude-inspired warm editorial design system and type hierarchy documented

## Stage 2 — Engineering foundation
- [x] React + TypeScript + Vite application foundation
- [x] Tailwind design tokens and responsive application shell
- [x] Supabase JavaScript client and safe browser-key boundary
- [x] GitHub source control and Cloudflare Pages target
- [ ] Repeatable clean install/build and CI verification
- [ ] Verify environment configuration and production deployment lifecycle

## Stage 3 — Identity, organisations and multi-tenancy
- [x] Supabase Auth sign-up, sign-in and sign-out interface
- [x] Organisation/workspace creation and initial owner membership
- [x] Role vocabulary stored: owner, admin, member, viewer
- [x] RLS enabled on inspected public business tables
- [x] Organisation-scoped policies and creator bootstrap flow
- [ ] Email confirmation/recovery lifecycle QA (public-first auth, Google OAuth, email/password, duplicate-account guidance and password reset implemented in auth repair branch; Supabase URL/template/provider configuration still requires verification)
- [ ] Two-user/two-tenant isolation test suite
- [ ] Invitation and role-management workflow

## Stage 4 — Unified business data model
- [x] Organisations and memberships
- [x] Customers, leads, opportunities and communications
- [x] Catalog items, quotes and quote items
- [x] Projects, milestones and tasks
- [x] Invoices, invoice items, payments and payment allocations
- [x] Integration connections and import job records
- [x] Composite tenant relationships, constraints and query indexes
- [ ] CSV import validation and mapping workflow
- [ ] Payment allocation reconciliation and data-retention controls
- [ ] Full tenant-isolation and referential-integrity acceptance tests

## Stage 5 — Event and workflow foundation (deferred)
- [x] Business event, workflow definition/run, approval and durable queue tables
- [x] Audit history triggers across inspected domain tables
- [x] Durable job claim/lease, completion and failure functions
- [x] Active `process-jobs` Edge Function (version 6)
- [x] Active one-minute scheduled worker invocation
- [x] Worker retry/dead-letter path and approval request/resume primitives
- [ ] Canonical domain event catalogue and payload validation
- [ ] Atomic domain-event publication from business operations
- [ ] Event-to-workflow matching and idempotent job enqueueing
- [ ] Trigger condition evaluation and workflow version snapshotting
- [ ] Complete typed business action registry (first production action `task.create` is implemented; remaining business actions are not)
- [ ] Full approval rejection/expiry/resume acceptance suite (owner/admin enforcement and approve/reject/expiry paths are implemented; full automated end-to-end coverage remains)
- [x] Workflow run history, approval inbox and queue/failure monitoring surfaces in the Workflows panel
- [ ] End-to-end tenant-safe workflow and failure-recovery tests
- [ ] Reconcile live migration history with checked-in migration baseline

### Stage 5.2 — Workflow definition management (deferred; excluded from current client release)
- [x] Authenticated, tenant-scoped workflow-definition API
- [x] Owner/admin write enforcement and member/viewer read-only API access
- [x] Version-checked updates and safe disabled-by-default create/edit/duplicate flows
- [x] Workspace Workflows route behind the Preview-only feature flag
- [x] Visual trigger-and-action builder for the currently supported lead-created event
- [x] Event-emission, approval-request and idempotent task-creation step configuration
- [x] Tenant-scoped workflow run history, approval inbox and queue health panel
- [x] Owner/admin approval decisions with atomic resume enqueue, rejection and expiry handling
- [x] Automated UI-contract checks added to CI
- [ ] Signed-in browser acceptance for owner/admin and member/viewer roles
- [ ] Verify real create/edit/duplicate/enable/disable flows and UI loading/empty/error states in Preview

## Stage 6 — Demand engine (implementation complete; Preview acceptance pending)
- [x] Lead capture with validated, idempotent writes and tenant-scoped ownership
- [x] Source attribution with source detail / campaign context and workspace-level source breakdown
- [x] Lead qualification lifecycle: new, contacted, qualified, disqualified and converted
- [x] Lead assignment restricted to workspace members and editor roles
- [x] Follow-up scheduling, overdue/upcoming queue and lead lifecycle audit trail
- [x] Contact and response history as immutable, append-only interaction records
- [x] Viewer read-only access; editor-only capture, update and interaction logging
- [ ] Signed-in Preview browser acceptance for owner/member and viewer roles, including success, empty, loading and failure states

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
The frontend supports authentication, workspace creation, a live Demand workspace (lead capture, attribution, qualification, assignment, follow-up scheduling and interaction history), customer records, basic invoice recording/visibility, dashboard summaries and audit activity. Other engine navigation is not proof those workflows are live.

The active Supabase project has a deployed queue worker and scheduler, but automatic domain-event publication from normal business operations and event-to-workflow dispatch are not yet verified. The worker supports health checks, workflow execution/resume, event emission, approval requests and idempotent task creation. The action registry is still intentionally narrow; additional business actions and broader event contracts remain future work.

**Current work:** Workflow UI and workflow-builder release are deferred. The unfinished workflow panel is removed from the business application so it cannot block the client-facing product. Existing workflow database tables, Edge Functions and queue infrastructure are retained but dormant; they are not part of the current customer release and must not be represented as a released capability. Stage 6 — Demand Engine is implemented in the current Preview branch; its signed-in browser acceptance gate remains open. Revisit workflow design later with a fresh product and technical specification. See [the engineering progress log](PROGRESS_LOG.md) and [migration reconciliation](MIGRATION_RECONCILIATION.md).
