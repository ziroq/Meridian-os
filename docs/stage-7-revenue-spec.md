# Stage 7 — Revenue engine specification

Status: built on branch `stage7-revenue`. Forecast-versus-cash comparison is not yet built.

## What this stage solves

Pipeline tools such as HubSpot and Pipedrive track deals up to "won", then stop. Their forecast is an estimate that is never checked against money actually received. Meridian keeps the deal in the same record as the customer, the delivery and the invoices, so the revenue stage can be verified against cash.

## Scope delivered

1. **Lead to deal in one step.** `convert_lead_to_opportunity` creates the customer (if missing) and the deal, and marks the lead converted. Repeat calls return the same deal.
2. **Stage rules enforced by the database.** A lost deal needs a reason. A won or lost deal can't change stage. Every stage change is recorded in `opportunity_stage_history`.
3. **Weighted forecast.** `revenue_pipeline_summary` groups deals by stage and currency. Win chances: qualification 10%, discovery 25%, proposal 50%, negotiation 75%, won 100%, lost 0%.
4. **Events.** `opportunity.created`, `opportunity.stage_changed`, `opportunity.won` and `opportunity.lost` publish to the business event stream, so workflows can react to them.
5. **Screen.** Revenue & customers shows the open pipeline, the weighted forecast, the won total, leads ready to convert, and a stage board.

## Acceptance tests (run in a rolled-back transaction, all passing)

- Converting a lead creates one deal and marks the lead converted.
- A retried conversion returns the same deal.
- Stage history records the creation plus two moves.
- Moving to lost without a reason is blocked.
- A won deal publishes `opportunity.won` once.
- A closed deal cannot change stage.
- The weighted total for a won deal equals its full value.

## Not yet built (required before Stage 7 is complete)

- **Forecast against cash.** For each period: won value, invoiced value, and cash actually collected, with the difference shown. This needs the invoice-to-deal link (`invoices.project_id` to `projects.opportunity_id`) and the payments table.
- **Deal to delivery handoff.** Won deals should create a project and a first invoice. This belongs to Stage 8.
- **Forecast by close month.** Use `expected_close_at` to group deals into months.

## Known risk

The Workflow API integration job in CI failed on this run, although the same job passed on the previous pull request. It was re-triggered by this commit to confirm whether the failure is flaky.
