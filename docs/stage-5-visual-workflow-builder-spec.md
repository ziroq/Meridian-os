# Stage 5 — Visual workflow builder specification

Status: proposed, awaiting owner approval before build.

## Goal
Let an owner or admin build a workflow the way they'd build it in Make: a trigger node, then action nodes added with "+", connected in order, with a visible approval branch when needed. Anything built visually must run on the existing engine without changes to the worker.

## Scope for the first release
- Trigger: "A new lead is captured" (`lead.created`). Only this trigger until more exist.
- Actions: "Create a task" (`task.create`) and "Ask for approval" (`approval.request`), with approval placed before the task.
- Visual canvas: trigger node, action nodes, "+" between nodes, drag to reorder, delete a node, a side panel to edit a node.
- Save, switch on, pause, and view run history (already exists on the Workflows screen).

Out of scope for this release: branching logic, conditions, loops, other triggers, other actions, AI-generated workflows, and billing.

## Data model
No schema change. The canvas edits the existing `workflow_definitions.definition` JSON:
```
{
  "trigger": { "event_type": "lead.created" },
  "steps": [
    { "id": "...", "type": "approval.request", ... },
    { "id": "...", "type": "task.create", "payload": { ... } }
  ]
}
```
The canvas order is the `steps` array order. Each node keeps a stable `id`, so a run already in progress keeps its meaning when a workflow is edited.

## Versioning rule
Editing an enabled workflow creates a new `version` number. Runs that started on an older version finish on that version. This prevents a live edit from changing work that's already in progress. The first release may store the version number and keep one current definition, with full version history in the next release.

## Validation (enforced before save)
- Name: 2 to 120 characters.
- Exactly one trigger.
- At least one action.
- Task title: 2 to 240 characters.
- Approval wording: at most 2,000 characters.
- No unsupported step types.

## Permissions
Owners and admins can create, edit, switch on, and pause. Members and viewers can see the canvas read-only. Enforced by the existing row-level security on `workflow_definitions`.

## Acceptance criteria
1. Owner can build a three-step workflow on the canvas and save it.
2. Saved workflow reloads on the canvas exactly as built.
3. Adding a lead triggers the saved workflow and creates the task as configured.
4. Approval step pauses the run and a decision resumes it.
5. Member cannot edit; viewer cannot see edit controls.
6. Invalid input is blocked with a clear message.

## Build approach
- Use an open-source canvas library (free, MIT-licensed), checked for compatibility with React and the current build.
- Canvas is a view over the JSON above. The JSON stays the source of truth, so the AI layer (later) can read and write the same format.
- Mobile: the canvas scrolls horizontally, with the side panel as a full-screen sheet.

## Open decisions for the owner
1. Confirm the first-release scope above.
2. Confirm that editing an enabled workflow should create a new version (recommended).
