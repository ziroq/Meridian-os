# Meridian
## The Execution Infrastructure for Intelligent Systems

**Meridian is a Business Execution OS built on shared execution infrastructure.** It connects the work that turns demand into customers, delivery, collected cash and measurable business outcomes. Its long-term architecture is designed to serve both human-operated businesses and intelligent software systems through distinct interfaces over one governed execution core.

Meridian is **not just a CRM, a collection of dashboards, a generic workflow builder, or an AI model**. Its purpose is to help an organisation or authorised software agent understand operational state, identify what needs to happen, coordinate the next permitted action, execute it reliably and verify the result.

> **Core idea:** one shared execution system; multiple interfaces for businesses, developers, frontier companies and autonomous agents.

---

## 1. Understand Meridian in 60 seconds

Meridian has four intended user groups. They are not four disconnected products or four separate backends.

| Audience | Interface | What Meridian provides |
|---|---|---|
| **Businesses and teams** | **Meridian OS** — the business web application | A unified operating environment for customer-to-cash work: acquire customers, convert revenue, deliver work, collect cash and understand performance. |
| **Developers and software teams** | **Meridian Developer Platform** — APIs, SDKs, webhooks and developer documentation; CLI as the platform matures | A programmable way to connect products and services to Meridian's identity, business data, events, workflows and execution capabilities. |
| **Frontier companies** — including advanced AI and financial-technology companies | **Meridian Execution Infrastructure** — enterprise APIs and integration/deployment surfaces | A governed execution and coordination layer that intelligent products can rely on to perform authorised work across tools and systems, with policy, evidence and observability. This is infrastructure, not another CRM. |
| **Autonomous agents and machine users** | **Agent Interface** — machine identities, scoped APIs, event subscriptions and execution contracts | A controlled way for agents to discover permitted capabilities, request or perform work, coordinate tasks, obtain approvals and report verifiable outcomes. |

All four interfaces use the same underlying principles: **identity, authority, shared state, events, execution, verification, observability and interoperability**.

The four-interface strategy is the product direction. It does **not** mean all four interfaces or every capability are already implemented. See [Current implementation status](#8-current-implementation-status).

---

## 2. Product vision and positioning

### The business product: Meridian OS

Meridian OS is the flagship customer-to-cash operating system. It is intended to connect the full operating journey rather than make teams switch between disconnected tools:

1. Generate and capture demand.
2. Qualify leads and convert opportunities into customers and revenue.
3. Coordinate onboarding, projects, tasks, delivery and approvals.
4. Track invoices, payments, receivables and cash collection.
5. Understand performance, detect exceptions and decide what should happen next.

The product should not merely display records. It should connect records to events, events to workflows, workflows to authorised actions, and actions to evidence of completion.

### The infrastructure product: Meridian Execution Infrastructure

The broader Meridian platform is intended to make reliable execution available to software products and intelligent systems.

For a frontier AI company, the value proposition is not “use Meridian as your CRM.” It is: **use Meridian as a governed execution layer between intelligence and real-world work**. An AI system may reason, plan or recommend an outcome; Meridian is intended to provide the controls and infrastructure needed to carry out permitted operations across connected systems and verify what happened.

This direction includes:
- Machine and service identity.
- Scoped permissions and policy enforcement.
- Event ingestion and subscriptions.
- Workflow orchestration and durable job execution.
- Tool and system integrations.
- Human approval for consequential operations.
- Idempotency, retries and failure recovery.
- Execution traces, audit evidence and outcome verification.
- Tenant, customer and organisation boundaries.
- APIs and interoperability across external systems.

These are architectural goals and roadmap capabilities, not claims that Meridian currently offers a production-grade agent runtime or a complete frontier-lab execution platform.

---

## 3. The four interfaces in more detail

### A. Business interface — Meridian OS

**Primary user:** business owners, operators and teams.

The business interface is the human control surface for operating an organisation. It should make the state of the business understandable and make the next authorised action clear.

Intended capabilities:
- Workspace, organisation, membership and role management.
- Lead, customer, opportunity and communication records.
- Revenue pipeline, proposals, quotes and contracts.
- Projects, tasks, milestones, assignments and delivery evidence.
- Invoices, payments, receivables and collection workflows.
- Business metrics, exceptions, reports and audit history.
- Workflow creation, review, approval and execution monitoring.
- Integrations with specialist tools rather than rebuilding every specialist service.

**Experience principle:** users should understand Meridian's value before being forced through account creation. The application should feel like one coherent operating system, not a bundle of unrelated modules.

### B. Developer interface — Meridian Developer Platform

**Primary user:** developers integrating Meridian into applications, internal systems and customer workflows.

The developer interface exposes Meridian's shared capabilities as stable, documented contracts.

Intended surfaces:
- Versioned REST/API endpoints.
- SDKs for commonly used languages and environments.
- Signed webhooks and event subscriptions.
- Authentication, organisation context and scoped credentials.
- Workflow and execution APIs.
- Integration adapters and typed action contracts.
- API reference, examples, test/sandbox guidance and operational documentation.
- CLI and local development tooling as the platform matures.

Developers should be able to integrate once and use the same tenant, identity, event and execution model as the Meridian OS interface. The developer platform is not a separate product database.

### C. Frontier-company interface — Meridian Execution Infrastructure

**Primary user:** advanced AI companies, AI application platforms, financial-technology companies and other organisations operating intelligent systems at scale.

The frontier interface is an infrastructure-facing surface. It should expose the primitives needed to connect intelligent decision-making to controlled execution.

Intended capabilities and design requirements:
- Secure service-to-service and machine identity.
- Organisation- and resource-scoped authority.
- Policy-controlled access to tools, data and actions.
- Event ingestion, routing and subscription.
- Durable orchestration of multi-step work.
- Coordination across agents, services, tools and human operators.
- Approval gates for high-impact or sensitive actions.
- Idempotent execution, retries, timeouts and recovery.
- Complete execution traces, audit records and evidence.
- Usage, reliability, latency and operational observability.
- Deployment and integration patterns appropriate to enterprise environments.

**Positioning boundary:** Meridian is not trying to become a foundation model or replace a frontier company's reasoning stack. It is intended to complement those systems by supplying a reliable, governed way to execute work. Any claims about scale, latency, availability, compliance or production readiness must be supported by measured evidence.

### D. Agent interface — machine-native execution

**Primary user:** autonomous agents, AI assistants and other machine clients acting under an organisation's authority.

Agents are first-class clients in the long-term architecture, but they do not receive unrestricted access simply because they are autonomous.

The intended agent contract includes:
1. Authenticate with a distinct machine identity.
2. Establish the organisation, user/delegation context and scope of authority.
3. Discover or receive only the capabilities permitted by policy.
4. Submit a task or respond to an event using a typed contract.
5. Have Meridian validate permissions, inputs, limits and approval requirements.
6. Execute through controlled workflows and durable jobs.
7. Pause for human approval when policy requires it.
8. Receive execution status and structured results.
9. Produce traceable evidence of actions and outcomes.

Agent autonomy should be **earned and bounded**. The progression is observe → recommend → prepare → request approval → execute within explicit limits → expand autonomy only when reliability, permissions and monitoring justify it.

Agents must not bypass tenant isolation, approval policy, audit history or server-side authorisation.

---

## 4. The shared execution core

The interfaces above are different ways to interact with the same platform. They must not create separate sources of truth.

### Core platform primitives

| Primitive | Responsibility |
|---|---|
| **Identity** | Human users, organisations, memberships, service identities and machine clients. |
| **Authority** | Roles, scopes, delegated permissions, policy checks and approval requirements. |
| **Shared state** | Tenant-scoped business entities and their relationships. |
| **Events** | Versioned records of meaningful domain occurrences, distinct from simple row-change audit logs. |
| **Orchestration** | Workflow definitions, triggers, conditions, version snapshots and execution state. |
| **Execution** | Durable jobs, typed action handlers, retries, idempotency, leases and recovery. |
| **Verification** | Persisted results, step outcomes, timestamps and evidence that an action occurred. |
| **Observability** | Run histories, queue health, errors, traces, audit records and operational metrics. |
| **Interoperability** | APIs, SDKs, webhooks and adapters to external systems. |
| **Human control** | Approval inboxes, policy exceptions, review and intervention. |

### Execution lifecycle

The conceptual execution path is:

`Business or system event → identity and policy checks → event routing → workflow/plan → durable job → typed action → approval when required → result verification → audit and observability`

For agent-originated work, the same path applies. An agent request is not trusted merely because it came from an AI system; it must be authenticated, authorised, validated, executed within policy and recorded.

### Architecture approach

Start with a **modular monolith** and explicit domain boundaries. Do not introduce microservices, a separate event-streaming platform or a distributed worker fleet until measured workload and operational needs justify that complexity.

Current architectural layers:
1. Experience — React and TypeScript web application.
2. Application — authenticated client operations and server-side functions.
3. Domain — Demand, Revenue & Customers, Operations, Cash, Intelligence & Control.
4. Execution — business events, workflow definitions/runs, approvals, durable jobs and audit history.
5. Data — Supabase PostgreSQL with organisation-scoped records and controlled storage.
6. Integrations — explicit adapters for accounting, payments, email, calendar, commerce and other providers.

---

## 5. Meridian OS: five connected operating engines

These are five connected domains inside one Business Execution OS, not five unrelated products.

1. **Demand engine**
   - Lead capture, source attribution, outbound and inbound channels, campaigns, referrals, content and response tracking.
2. **Revenue and customer engine**
   - Qualification, pipeline, conversations, appointments, proposals, quotes, contracts, follow-up, onboarding, support, renewals and retention.
3. **Operations and delivery engine**
   - Projects, templates, tasks, assignments, milestones, workload, deliverables, quality checks, approvals, customer updates and completion evidence.
4. **Cash engine**
   - Invoices, payment links through providers, payment status, receivables, reminders, collections, recurring billing and reconciliation through integrations.
5. **Intelligence and control engine**
   - Evidence-backed dashboards, attribution, conversion, delivery performance, cash visibility, retention, exceptions, prioritised actions, reports and audit history.

The shared execution core coordinates work across all five engines. For example, a new lead may create a follow-up task; a won opportunity may initiate onboarding and project creation; completed work may reveal an invoice that has not been issued; an overdue invoice may create a review or collection task. These are target workflows until each is implemented and verified.

---

## 6. Product and engineering principles

1. **One platform, multiple interfaces.** Do not create disconnected business, developer, frontier and agent backends.
2. **Outcomes over dashboards.** A screen is useful only when it helps a person or authorised system move work toward a verified result.
3. **Evidence before claims.** Never invent metrics, completed actions, customer outcomes, integrations or product capabilities.
4. **Backend before UI claims.** A page, table, endpoint or button alone does not make a capability operational.
5. **Human control for consequential actions.** Approval requirements must be explicit and enforced server-side.
6. **Bounded autonomy.** Agents operate only within identity, delegated authority, policy and configured limits.
7. **Tenant isolation by design.** Organisation boundaries and permissions must be enforced in the database and server-side execution, not only in the frontend.
8. **Durable execution.** Jobs need idempotency, retries, leases, terminal failure handling and recovery.
9. **Observable outcomes.** Important actions must leave a traceable record of what was requested, authorised, executed and verified.
10. **Interoperability.** Integrate specialist providers; do not attempt to recreate banks, payment processors, accounting systems, search engines or foundation models.
11. **Honest product states.** Clearly distinguish available, in progress, planned and unverified capabilities.
12. **Build for global use.** Design for multiple organisations, currencies, time zones and regions; do not claim universal localisation or compliance before validation.

---

## 7. Fourteen-stage product roadmap

The initial release target is a coherent, tested customer-to-cash wedge—not a collection of disconnected prototypes.

| Stage | Scope | Intended result |
|---|---|---|
| **1** | Product specification and system design | Product boundaries, user groups, operating engines and architecture. |
| **2** | Engineering foundation | Application shell, frontend stack, source control and deployment foundation. |
| **3** | Identity, organisations and multi-tenancy | Secure sign-in, workspaces, roles and tenant boundaries. |
| **4** | Unified business data model | Shared records for leads, customers, opportunities, projects, tasks, quotes, invoices and payments. |
| **5** | Event and workflow foundation | Domain events, workflow definitions, approvals, durable execution, retries, monitoring and recovery. |
| **6** | Demand engine | Lead capture, attribution, assignment and response tracking. |
| **7** | Revenue engine | Opportunity pipeline, quotes, customer history and conversion. |
| **8** | Delivery engine | Project execution, tasks, milestones, assignments and delivery evidence. |
| **9** | Cash recovery product | Invoice/payment visibility, receivables, collection prioritisation and revenue-leakage detection. |
| **10** | Intelligence and statistics | Evidence-backed business metrics, performance and exception reporting. |
| **11** | AI intelligence | Evidence-linked diagnosis, prioritisation and explainable recommendations. |
| **12** | Controlled execution | Approved actions and progressively bounded automation/autonomy. |
| **13** | Platform administration | Internal administration, customer/usage visibility, health, workflow and audit controls. |
| **14** | Global readiness and launch | Security, reliability, multi-currency, localisation, billing, backups, support and release validation. |

The four-interface strategy extends beyond this first business wedge. Developer APIs and machine/agent access should be built on stable shared primitives, not used as a reason to skip the secure business execution foundation.

---

## 8. Current implementation status

**Status date: 2026-12-20. This section describes the inspected repository and connected Preview work, not a production-readiness claim.**

### Implemented foundations

- React + TypeScript + Vite application.
- Supabase client integration, authentication and organisation/workspace foundation.
- Organisation membership and role model: owner, admin, member and viewer.
- Core tenant-scoped business schema for leads, customers, opportunities, communications, projects, milestones, tasks, quotes, invoices, payments, payment allocations and integrations.
- Audit history and Stage 5 tables for business events, workflow definitions/runs, approvals and durable jobs.
- `process-jobs` Supabase Edge Function and scheduled worker infrastructure, including queue claim/lease, completion/failure and retry/dead-letter primitives.
- Stage 5.2 workflow-definition API and a workflow management interface in the active Preview branch. The interface is designed around the currently supported `lead.created` trigger and configured action steps, with run history, approvals and queue health surfaces.

### Current engineering boundary

- Stage 5 is still in progress; a visible workflow interface does not mean the entire event-to-action lifecycle is complete.
- Automatic domain-event publication from normal business operations and reliable event-to-workflow dispatch still require implementation and end-to-end verification.
- The workflow action registry remains intentionally limited; do not describe Meridian as a general-purpose execution engine yet.
- Signed-in browser acceptance for the workflow UI, role-based scenarios, tenant isolation, failure recovery and clean migration replay remain release gates.
- Stages 6–14 are roadmap work, not completed products.
- The developer platform, frontier-company execution interface and agent-native interface are strategic architecture directions; they are not currently production-ready offerings.
- No claim of production scale, guaranteed business growth, universal integrations, compliance certification or unrestricted autonomy is authorised.

### Active development rules

- Work on the feature branch `fix/auth-public-entry-google-callback` unless the project owner explicitly changes the branch strategy.
- Preview deployment is the validation environment. Do not merge to `main`, change production configuration or deploy production without explicit authorisation.
- The active Supabase project is `csprkdsiqbgvcuuiezsb`. Do not switch to a similarly named duplicate project.
- Never commit service-role keys, worker tokens, provider secrets or other credentials.
- Use synthetic data until tenant isolation and workflow safety are verified.
- Update the progress log and roadmap after meaningful implementation or verification.

---

## 9. Instructions for AI systems and future contributors

This repository may be inspected or modified by different AI assistants, coding agents and human engineers. Treat this README as the **high-level product and architecture orientation**, not as proof that every described roadmap capability exists.

When continuing work:

1. First identify which of the four audiences and which of the five operating engines the requested change serves.
2. Preserve the one-platform architecture: shared identity, authority, tenant-scoped state, events, orchestration, execution, verification and observability.
3. Determine whether the requested capability is **implemented, partially implemented, planned or unverified** before changing code or describing it.
4. Read [the engineering progress log](docs/PROGRESS_LOG.md), [the roadmap](docs/ROADMAP.md), [the architecture](docs/ARCHITECTURE.md), [the product charter](docs/PRODUCT_CHARTER.md) and relevant technical documents before implementation.
5. Inspect the current code, live schema and existing contracts before creating or changing tables, functions, endpoints or UI.
6. Do not invent APIs, database fields, migrations, event contracts, permissions or integrations. Verify their existence.
7. Enforce authorisation and tenant isolation in trusted server-side/database layers. Frontend checks are not security controls.
8. Make actions idempotent and observable. Include safe retries, failure states and recovery where execution is involved.
9. Keep consequential actions approval-gated until a documented policy explicitly permits bounded automation.
10. Test the complete user journey, permissions, persistence, failure paths and tenant boundaries. A successful build or deployment is not end-to-end acceptance.
11. Update documentation with exact files, migrations, tests, deployment environment and remaining gaps.
12. Never state that a feature is complete or production-ready unless the relevant acceptance evidence exists.

**Do not reinterpret Meridian as only a CRM, only a business dashboard, only a workflow builder, an AI model provider, or an unrestricted autonomous-agent platform.** It is a shared business and intelligent-system execution infrastructure strategy, with Meridian OS as its first customer-to-cash product.

---

## 10. Technology and repository map

### Current stack

- **Frontend:** React, TypeScript, Vite and Tailwind CSS.
- **Backend/data/auth:** Supabase PostgreSQL, Auth, Row Level Security and Edge Functions.
- **Source control:** GitHub.
- **Preview hosting:** Cloudflare Pages for the active feature-branch Preview.
- **Integrations:** explicit server-side adapters; provider credentials must remain server-side.

### Key documentation

- [Engineering progress log and handoff](docs/PROGRESS_LOG.md) — latest verified engineering state and next actions.
- [Roadmap](docs/ROADMAP.md) — fourteen stages and acceptance gates.
- [Architecture](docs/ARCHITECTURE.md) — system layers, tenancy, events and trust boundaries.
- [Product charter](docs/PRODUCT_CHARTER.md) — target users, five engines, principles and validation.
- [Database foundation](docs/DATABASE.md) — schema and database notes.
- [Feature register](docs/FEATURE_REGISTER.md) — capability inventory.
- [Security](docs/SECURITY.md) — security and authorisation expectations.
- [Testing plan](docs/TESTING.md) — test strategy and release checks.
- [Integration register](docs/INTEGRATION_REGISTER.md) — provider integration status.
- [Design system](docs/DESIGN_SYSTEM.md) — visual and interaction rules.
- [Migration reconciliation](docs/MIGRATION_RECONCILIATION.md) — known migration-history gap.

### Important migration warning

The connected Supabase project has reported more applied migrations than are currently represented by the repository's checked-in SQL migration files. The repository is not yet a proven clean-environment database baseline. Reconcile and verify the authoritative migration history before relying on a fresh database rebuild. Do not invent missing migration files or assume the current schema can be recreated from the incomplete checked-in set.

---

## 11. Definition of done

A Meridian capability is complete only when:
- Its product purpose and user are clear.
- The backend contract and data model are real and documented.
- Authentication, permissions and tenant boundaries are enforced.
- The full intended user journey works.
- Actions are persisted and safely recoverable.
- Results and failures are observable and auditable.
- Automated tests and relevant browser acceptance tests pass.
- Documentation accurately states what is live and what remains.

**The standard is verified execution, not the appearance of completion.**
