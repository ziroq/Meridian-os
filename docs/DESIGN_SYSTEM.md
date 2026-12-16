# Design System

## Product direction
Premium, calm, precise and operational. Meridian should feel like a mature business operations product: clear information hierarchy, restrained visual language and high information quality. Avoid generic AI-dashboard styling, decorative gradients and ungrounded performance claims.

## Foundations
- Light theme with a white primary surface and a very light grey application canvas.
- Charcoal primary text; muted secondary text; subtle neutral borders.
- Restrained purple accent: `#7457A6`; accent surface: `#F1EDF7`.
- DM Sans for interface text and Manrope for display headings, with system fallbacks.
- 4px base spacing rhythm, primarily using 8px increments.
- Small radii for controls; medium radii for panels; subtle shadows only where elevation communicates hierarchy.
- Design tokens live in `tailwind.config.ts` and `src/index.css`. Do not introduce one-off colours without a reason.

## Interaction and accessibility
- Every interactive element must have a meaningful action or be visibly and accessibly disabled.
- Keyboard focus must remain visible; use the global focus-visible treatment.
- Respect `prefers-reduced-motion`.
- Use semantic buttons, labels and headings; do not rely on colour alone to communicate status.
- Provide hover, focus, active, disabled, loading, empty, error and success states where relevant.
- Confirm destructive or consequential actions; provide undo when practical.
- Maintain readable contrast and usable touch targets on mobile.

## Responsive behaviour
- Mobile-first layouts; navigation collapses into a dismissible drawer.
- Avoid horizontal page overflow at 320px.
- Tables and dense operational views must provide a deliberate mobile treatment rather than simply shrinking desktop columns.
- Keep primary actions visible and reachable at narrow widths.

## Application navigation
Overview; Demand; Revenue & Customers; Operations; Cash; Intelligence; Workflows; Integrations; Team; Reports; Billing; Settings; AI Assistant (later). Platform administration is separate and must use server-side authorisation; hiding a route is not security.

## Core component inventory
Implemented shared primitives in `src/components/ui.tsx`:
- `PageHeader` for consistent page hierarchy and workspace status.
- `MetricCard` for clearly labelled business measures, including an accessible unavailable-data state.
- `EmptyPanel` for honest, consistent no-data messaging.
- `StatusPill` for restrained status presentation.

The application shell currently includes responsive sidebar navigation, a mobile navigation dialog with keyboard focus trapping, focus restoration and background scroll locking, keyboard dismissal with Escape, a Ctrl/Cmd+K search-panel shortcut and reusable engine navigation. These are interface foundations; workspace search is not connected to business records yet.

Planned shared components include buttons, icon buttons, inputs, selects, date controls, tables, filters, tabs, dialogs, drawers, charts, notifications, loading/error states and evidence panels. Build these as real reusable components when the corresponding workflows are implemented.

## Data presentation rules
- Never show invented live metrics, activity, customers, integrations or payment status.
- Distinguish unavailable data from a genuine zero.
- Show source, freshness and confidence for derived business signals.
- Label forecasts and estimates as such, and explain their assumptions.
- Make evidence inspectable wherever the product recommends an action.

## Quality gate
Before a screen is considered ready, inspect mobile and desktop layouts, typography, spacing, contrast, keyboard focus, realistic data density, empty/loading/error states and actual interactions. A visual placeholder must not imply that an unimplemented feature is operational.
