# Architecture Decision Records

## ADR-001 — Modular monolith first
**Decision:** Use a modular React/TypeScript application and one PostgreSQL database with clear domain boundaries.
**Reason:** The first release needs a coherent customer-to-cash model without distributed-system overhead.
**Revisit when:** Measured throughput, team ownership or independent scaling justifies service separation.

## ADR-002 — Organisation is the tenant boundary
**Decision:** Every business record is scoped by organization_id; user access is mediated by organization_memberships and RLS.
**Reason:** One user may operate multiple businesses while each business's records remain isolated.
**Consequence:** Tenant identity is part of composite foreign keys.

## ADR-003 — Supabase Auth and PostgreSQL
**Decision:** Supabase provides authentication and the relational data layer.
**Reason:** Managed Auth, PostgreSQL, RLS and a low-operations starting point.
**Constraint:** The browser uses the publishable key only; privileged work stays server-side.

## ADR-004 — Evidence before intelligence
**Decision:** Metrics and recommendations are derived only from recorded, traceable data.
**Reason:** An empty or incomplete dataset must not look like live business performance.
**Consequence:** Unavailable values are distinct from zero; forecasts carry assumptions.

## ADR-005 — Approval before consequential execution
**Decision:** Sensitive actions require explicit approval until a narrowly scoped, low-risk automation is proven.
**Reason:** Customer trust, financial accuracy and reversibility.

## ADR-006 — Warm editorial interface
**Decision:** Use Newsreader for display headings, Instrument Sans for product UI, and JetBrains Mono for technical metadata. Use warm ivory, stone, charcoal and burnt orange; avoid pure-white surfaces and purple.
**Reason:** A calm, premium visual language inspired by Claude's restrained warmth, without copying proprietary assets or fonts.


## ADR-007 — Environment-aware email confirmation redirects
**Decision:** Signup supplies the current application origin as Supabase Auth's `emailRedirectTo`; production and approved preview origins must also be allow-listed in Supabase Auth.
**Reason:** Confirmation links must return users to the deployed product, never to a developer's localhost address.
**Consequence:** Auth redirect configuration is a deployment requirement and must be tested using a fresh signup on the production domain.
