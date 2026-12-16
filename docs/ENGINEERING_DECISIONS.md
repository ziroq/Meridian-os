# Engineering Decision Log
Record decisions with date, context, decision, alternatives, consequences and status. Amend rather than silently overwrite.

## ADR-001 — Modular monolith first
Begin with clear domain boundaries in one deployable application. Avoid distributed complexity until scale/reliability/team needs justify it.

## ADR-002 — Shared business model
Five engines share customer identity and linked lifecycle records to prevent broken hand-offs and duplicate records.

## ADR-003 — Evidence-based execution
Distinguish recommended, attempted, human-reported, externally confirmed and outcome-verified actions.

## ADR-004 — Integrate specialist infrastructure
Use official ad, search, social, email, calendar, payment and accounting APIs where suitable; build coordination, intelligence and verification.

## ADR-005 — Free-tier-first
Use free tiers/open source in development. Upgrade when customer usage, reliability or economics justify it. Respect quotas, pauses and production limitations.

## ADR-006 — Deterministic core
Permissions, financial verification, calculations and core business rules must work without AI.

## ADR-007 — Human approval
Consequential external communications, ad spend, refunds and financial changes require approval by default.

## ADR-008 — Proposed stack
React, TypeScript, Vite, Tailwind, shadcn/ui, Supabase, GitHub and Netlify. Validate limits and fit before production.

## ADR-009 — Meridian name
Working name only, subject to trademark, domain and market clearance.
