import { useState } from "react";
import { ArrowLeft, ArrowRight, LoaderCircle, Plus, ShieldQuestion, Trash2, Workflow, ListChecks, Zap } from "lucide-react";

export type Step = {
  id: string;
  type: string;
  reason?: string;
  action_type?: string;
  expires_in_seconds?: number;
  payload: Record<string, unknown>;
};

export type Definition = {
  trigger: { event_type: string };
  steps: Step[];
  lineage?: string;
};

export const MAX_STEPS = 5;
const priorities = ["low", "normal", "high", "urgent"];

type Props = {
  initialName: string;
  initialDescription: string;
  initialSteps: Step[];
  saving: boolean;
  onCancel: () => void;
  onSave: (input: { name: string; description: string | null; steps: Step[] }) => void;
};

function newId(prefix: string) {
  return prefix + "-" + crypto.randomUUID().slice(0, 8);
}
function taskStep(): Step {
  return {
    id: newId("task"),
    type: "task.create",
    payload: { title: "Follow up with new lead", description: null, priority: "normal", assign_to_lead_owner: true, use_event_customer: false }
  };
}
function approvalStep(): Step {
  return {
    id: newId("approval"),
    type: "approval.request",
    reason: "Confirm this lead should receive follow-up.",
    action_type: "workflow.lead_follow_up",
    expires_in_seconds: 86400,
    payload: {}
  };
}

export function validateWorkflow(name: string, steps: Step[]): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 120) return "Name must be between 2 and 120 characters.";
  if (steps.length < 1) return "Add at least one task.";
  if (steps.length > MAX_STEPS) return "Use at most " + MAX_STEPS + " steps.";
  if (!steps.some(step => step.type === "task.create")) return "Add at least one task.";
  if (steps.filter(step => step.type === "approval.request").length > 1) return "Use at most one approval step.";
  for (const step of steps) {
    if (step.type === "task.create") {
      const title = String(step.payload.title ?? "").trim();
      if (title.length < 2 || title.length > 240) return "Each task needs a title between 2 and 240 characters.";
      const details = String(step.payload.description ?? "");
      if (details.length > 4000) return "Task details must be 4,000 characters or fewer.";
    } else if (step.type === "approval.request") {
      if ((step.reason ?? "").trim().length < 2) return "The approval step needs a request message.";
      if ((step.reason ?? "").length > 2000) return "Approval wording must be 2,000 characters or fewer.";
    } else {
      return "This workflow contains an unsupported step.";
    }
  }
  return null;
}

export default function WorkflowBuilder({ initialName, initialDescription, initialSteps, saving, onCancel, onSave }: Props) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [selectedId, setSelectedId] = useState<string | null>(initialSteps[0]?.id ?? null);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState("");

  const hasApproval = steps.some(step => step.type === "approval.request");
  const selected = steps.find(step => step.id === selectedId) ?? null;
  const lowestMovableIndex = hasApproval ? 1 : 0;

  function addApproval() {
    if (hasApproval || steps.length >= MAX_STEPS) return;
    const step = approvalStep();
    setSteps([step, ...steps]);
    setSelectedId(step.id);
    setShowAdd(false);
    setError("");
  }
  function addTask() {
    if (steps.length >= MAX_STEPS) return;
    const step = taskStep();
    setSteps([...steps, step]);
    setSelectedId(step.id);
    setShowAdd(false);
    setError("");
  }
  function removeStep(id: string) {
    const next = steps.filter(step => step.id !== id);
    setSteps(next);
    setSelectedId(next[0]?.id ?? null);
    setError("");
  }
  function moveStep(id: string, direction: -1 | 1) {
    const index = steps.findIndex(step => step.id === id);
    const target = index + direction;
    if (index < 0 || target < lowestMovableIndex || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    setSteps(next);
  }
  function updateSelected(patch: Partial<Step>, payloadPatch?: Record<string, unknown>) {
    if (!selected) return;
    setSteps(steps.map(step => step.id === selected.id
      ? { ...step, ...patch, payload: payloadPatch ? { ...step.payload, ...payloadPatch } : step.payload }
      : step));
    setError("");
  }
  function submit() {
    const problem = validateWorkflow(name, steps);
    if (problem) { setError(problem); return; }
    onSave({ name: name.trim(), description: description.trim() || null, steps });
  }

  const card = "min-w-[180px] max-w-[220px] rounded-xl border px-4 py-3 text-left";

  return (
    <section className="panel mt-5 p-5">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onCancel} className="inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-ink"><ArrowLeft size={13}/>Back to workflows</button>
        <div className="flex gap-2">
          <button onClick={onCancel} className="rounded-lg border border-line px-3 py-2 text-[11px]">Cancel</button>
          <button onClick={submit} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-60">{saving && <LoaderCircle className="animate-spin" size={13}/>}Save workflow</button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] font-medium">Workflow name<input value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="New lead follow-up" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
        <label className="text-[11px] font-medium">Description<input value={description} maxLength={500} onChange={e => setDescription(e.target.value)} placeholder="What this workflow is for" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-[#F8E9E1] px-3 py-2 text-xs text-[#843E2C]">{error}</p>}

      <div className="mt-6 overflow-x-auto pb-3">
        <div className="flex items-center gap-3">
          <div className={card + " border-line bg-surface-soft"}>
            <div className="flex items-center gap-2 text-accent-strong"><Zap size={14}/><span className="text-[10px] font-semibold uppercase tracking-wider">Trigger</span></div>
            <p className="mt-2 text-xs font-semibold">A new lead is captured</p>
          </div>

          {steps.map((step, index) => {
            const isSelected = step.id === selectedId;
            const isApproval = step.type === "approval.request";
            return (
              <div key={step.id} className="flex items-center gap-3">
                <span className="h-px w-6 bg-line"/>
                <button onClick={() => setSelectedId(step.id)} className={card + " " + (isSelected ? "border-accent bg-canvas shadow-sm" : "border-line bg-canvas hover:border-accent")}>
                  <div className="flex items-center gap-2 text-accent-strong">
                    {isApproval ? <ShieldQuestion size={14}/> : <ListChecks size={14}/>}
                    <span className="text-[10px] font-semibold uppercase tracking-wider">{isApproval ? "Approval" : "Task " + (steps.slice(0, index + 1).filter(s => s.type === "task.create").length)}</span>
                  </div>
                  <p className="mt-2 truncate text-xs font-semibold">{isApproval ? (step.reason ?? "Approval") : String(step.payload.title ?? "Untitled task")}</p>
                </button>
              </div>
            );
          })}

          <div className="relative flex items-center gap-3">
            <span className="h-px w-6 bg-line"/>
            <button onClick={() => setShowAdd(v => !v)} aria-label="Add a step" className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-accent text-accent-strong hover:bg-surface-soft"><Plus size={16}/></button>
            {showAdd && (
              <div className="absolute left-14 top-0 z-10 w-56 rounded-xl border border-line bg-canvas p-2 shadow-md">
                <button disabled={hasApproval || steps.length >= MAX_STEPS} onClick={addApproval} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-soft disabled:opacity-40"><ShieldQuestion size={14}/>Ask for approval first</button>
                <button disabled={steps.length >= MAX_STEPS} onClick={addTask} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-soft disabled:opacity-40"><ListChecks size={14}/>Create a task</button>
                <p className="px-3 pt-2 text-[10px] text-muted">Up to {MAX_STEPS} steps. Approval always runs first.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {selected ? (
        <div className="mt-5 rounded-xl bg-surface-soft p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold">{selected.type === "approval.request" ? "Approval step" : "Task step"}</p>
            <div className="flex items-center gap-1">
              {selected.type === "task.create" && (
                <>
                  <button disabled={steps.findIndex(s => s.id === selected.id) <= lowestMovableIndex} onClick={() => moveStep(selected.id, -1)} aria-label="Move earlier" className="rounded-lg border border-line p-2 disabled:opacity-40"><ArrowLeft size={13}/></button>
                  <button disabled={steps.findIndex(s => s.id === selected.id) >= steps.length - 1} onClick={() => moveStep(selected.id, 1)} aria-label="Move later" className="rounded-lg border border-line p-2 disabled:opacity-40"><ArrowRight size={13}/></button>
                </>
              )}
              <button onClick={() => removeStep(selected.id)} aria-label="Remove step" className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-2 text-[11px] text-[#843E2C]"><Trash2 size={13}/>Remove</button>
            </div>
          </div>

          {selected.type === "task.create" ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-medium sm:col-span-2">Task title<input maxLength={240} value={String(selected.payload.title ?? "")} onChange={e => updateSelected({}, { title: e.target.value })} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
              <label className="text-[11px] font-medium sm:col-span-2">Task details<textarea rows={2} maxLength={4000} value={String(selected.payload.description ?? "")} onChange={e => updateSelected({}, { description: e.target.value || null })} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
              <label className="text-[11px] font-medium">Priority<select value={String(selected.payload.priority ?? "normal")} onChange={e => updateSelected({}, { priority: e.target.value })} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs">{priorities.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
              <label className="flex items-end gap-2 pb-2 text-[11px]"><input type="checkbox" checked={Boolean(selected.payload.assign_to_lead_owner)} onChange={e => updateSelected({}, { assign_to_lead_owner: e.target.checked })}/>Assign to the lead's owner</label>
            </div>
          ) : (
            <div className="mt-4">
              <label className="text-[11px] font-medium">Approval request<textarea rows={2} maxLength={2000} value={selected.reason ?? ""} onChange={e => updateSelected({ reason: e.target.value })} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
              <p className="mt-2 text-[10px] text-muted">The workflow pauses here until an owner or admin approves or rejects it.</p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-xs text-muted">Add a task to start building. Select any step to edit it.</p>
      )}
      <p className="mt-4 flex items-center gap-1.5 text-[10px] text-muted"><Workflow size={12}/>Saving a change to a live workflow creates a new version. Work already in progress keeps the version it started with.</p>
    </section>
  );
}
