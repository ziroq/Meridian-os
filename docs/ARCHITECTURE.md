# Meridian Architecture

## System intent
Meridian is a multi-tenant customer-to-cash operating system. It connects demand, customer/revenue conversion, delivery, cash and business intelligence through one organisation-scoped data model. It records operational facts, identifies exceptions, coordinates approved work and verifies outcomes.

## Architecture decision
Start as a modular monolith. Keep domain boundaries explicit in code and database tables; do not introduce microservices, event streaming infrastructure or a separate worker fleet before real workload requires them.

## Layers
1. Experience: responsive React + TypeScript web application.
2. Application: authenticated client operations through Supabase Data API; privileged integrations belong in server-side functions.
3. Domain: Demand, Revenue & Customers, Operations, Cash, Intelligence & Control.
4. Execution: versioned business events, workflow definitions/runs, approvals, durable job queue and audit history.
5. Data: Supabase PostgreSQL, tenant-scoped records and controlled file storage.
6. Integrations: accounting, payment, email, calendar and commerce providers through explicit adapters.

## Shared identity model
An organisation is the tenant boundary. A user may belong to multiple organisations through organization_memberships. Every business record carries organization_id. Cross-tenant relationships use composite foreign keys containing organization_id, preventing a record in one tenant from referencing another tenant's entity.

## Event lifecycle
A domain change is persisted as a business record. A database audit trigger records the row change. Explicit business events carry a versioned event_type, entity reference, actor, occurrence time, payload and optional idempotency key. Workflow definitions describe triggers and intended actions. Workflow runs and approvals persist execution state. job_queue stores durable work requests, retry count, scheduling time and idempotency key.

The queue schema is a foundation, not a running worker. No customer-facing automation is considered active until a worker claims jobs safely, retries failures, records outcomes and is monitored.

## Trust boundaries
- Browser receives only the Supabase URL and publishable key.
- Service-role/secret keys remain server-side and are never prefixed with VITE_.
- PostgreSQL RLS is the tenant security boundary; UI visibility is not authorisation.
- External actions require server-side credential handling and explicit approval rules.
- Imported and provider data are untrusted input and must be validated.

## Deployment
Vite builds a static frontend. Netlify hosts the frontend. Supabase provides Auth and PostgreSQL. Environment separation (local/preview/production) must use separate project credentials before public launch.

## Non-goals for the first release
No microservices, general ledger, payment processing, uncontrolled autonomous messaging, or claim of universal industry integrations.
