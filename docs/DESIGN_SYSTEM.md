# Meridian Design System

## Product direction
Meridian is a premium, warm, editorial business application. The interface should feel calm, intelligent, precise and operational. Its visual identity is built around warm ivory, parchment, soft off-white surfaces, charcoal typography and a distinctive burnt-orange accent. It must never default to a stark pure-white canvas or generic purple SaaS styling.

## Visual identity
- Application canvas: warm ivory `#F5F4F0`.
- Secondary surfaces: soft cream `#EAE5DD`.
- Cards and elevated surfaces: warm stone surface `#EEEAE3`, never pure white or blue-white.
- Primary text: warm charcoal `#403836`.
- Secondary text: muted warm grey `#756D67`.
- Signature accent: burnt orange `#C7603C`; hover/strong accent `#A64B31`.
- Accent background: soft peach `#F8C0A9`; secondary highlight `#E9A98F`.
- Borders: warm stone `#C6C0B8`.
- Do not introduce purple, cold blue-grey, pure-white surfaces, arbitrary gradients or one-off colours without a documented reason.

## Typography
- Newsreader is the display/editorial serif: page titles, major section headings and selected brand moments.
- Instrument Sans is the interface typeface: navigation, controls, labels, body copy, tables and data.
- JetBrains Mono is reserved for technical metadata, identifiers and system events.
- These are open, readily available typefaces chosen to create a distinctive editorial feel. They are not Anthropic's proprietary fonts.
- Keep hierarchy restrained. Do not use serif for dense tables or small controls.

## Foundations
- 4px base spacing rhythm, primarily using 8px increments.
- Small radii for controls; medium radii for panels; subtle shadows only where elevation communicates hierarchy.
- Orange is reserved for primary actions, active navigation, important highlights and meaningful signals. Do not make every icon orange.
- Use soft peach for secondary emphasis, chart accents and selected states.
- Tokens live in `tailwind.config.ts` and `src/index.css`. Components should use tokens rather than inventing local colour values.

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
- `WorkspaceSetup` for the first-time workspace foundation sequence.

The application shell includes responsive sidebar navigation, a mobile navigation dialog with keyboard focus trapping, focus restoration and background scroll locking, keyboard dismissal with Escape, a Ctrl/Cmd+K search-panel shortcut and reusable engine navigation. Workspace search is not connected to business records yet.

Planned shared components include buttons, icon buttons, inputs, selects, date controls, tables, filters, tabs, dialogs, drawers, charts, notifications, loading/error states and evidence panels. Build these as real reusable components when the corresponding workflows are implemented.

## Data presentation rules
- Never show invented live metrics, activity, customers, integrations or payment status.
- Distinguish unavailable data from a genuine zero.
- Show source, freshness and confidence for derived business signals.
- Label forecasts and estimates as such, and explain their assumptions.
- Make evidence inspectable wherever the product recommends an action.

## Quality gate
Before a screen is considered ready, inspect mobile and desktop layouts, typography, spacing, contrast, keyboard focus, realistic data density, empty/loading/error states and actual interactions. A visual placeholder must not imply that an unimplemented feature is operational.
