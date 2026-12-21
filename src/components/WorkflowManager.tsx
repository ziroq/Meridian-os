import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle, Check, Copy, LoaderCircle, Plus, RefreshCw,
  Workflow, X, Pencil, Power, GitBranch, ShieldCheck
} from "lucide-react";
import { supabase } from "../lib/supabase";

type StepType = "event.emit" | "approval.request" | "task.create";
type WorkflowStep = {
  id: string;
  type: StepType;
  event_type?: string;
  action_type?: string;
  reason?: string;
  expires_in_seconds?: number;
  payload?: Record<string, unknown>;
};
type WorkflowDefinition = {
  trigger: { event_type?: string };
  steps: WorkflowStep[];
};
type WorkflowRecord = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  trigger_type: "event" | "manual";
  definition: WorkflowDefinition;
  is_enabled: boolean;
  version: number;
  created_at: string;
  updated_at: string;
};
type WorkflowRun = { id:string; workflow_id:string|null; status:string; attempt_count:number; started_at:string|null; finished_at:string|null; last_error:string|null; input_snapshot:Record<string,unknown>; output_snapshot:Record<string,unknown>; created_at:string; updated_at:string };
type WorkflowApproval = { id:string; workflow_run_id:string|null; action_type:string; status:string; reason:string|null; expires_at:string|null; step_index:number; created_at:string };
type QueueItem = { id:string; job_type:string; status:string; attempts:number; last_error:string|null; created_at:string };
type Props = { organizationId: string; role: string };
type FormMode = "create" | "edit" | "duplicate";

const eventChoices = [
  { value: "lead.created", label: "A new lead is created" },
];
const inputClass = "mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs outline-none focus:border-accent";
const labelClass = "block text-[11px] font-medium text-ink";

async function callWorkflowApi<T>(
  organizationId: string,
  method: "GET" | "POST" | "PATCH",
  body?: Record<string, unknown>,
): Promise<T> {
  if (!supabase) throw new Error("Meridian is not connected to Supabase.");
  const { data, error } = await supabase.functions.invoke(
    `workflow-definitions?organization_id=${encodeURIComponent(organizationId)}`,
    { method, body },
  );
  if (error) {
    const context = error.context;
    if (context instanceof Response) {
      const responseBody = await context.clone().json().catch(() => null) as { error?: string } | null;
      throw new Error(responseBody?.error ?? error.message);
    }
    throw new Error(error.message);
  }
  return data as T;
}

function newStep(type: StepType): WorkflowStep {
  const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  return type === "event.emit"
    ? { id, type, event_type: "lead.review_requested", payload: {} }
    : type === "approval.request" ? { id, type, action_type: "workflow.approval", reason: "Review this workflow action", expires_in_seconds: 86400, payload: {} } : { id, type, payload: { title: "Review new lead", description: "Follow up with the newly created lead.", priority: "normal", assign_to_lead_owner: true } };
}

const starterDefinition: WorkflowDefinition = {
  trigger: { event_type: "lead.created" },
  steps: [newStep("event.emit")],
};

export default function WorkflowManager({ organizationId, role }: Props) {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [approvals, setApprovals] = useState<WorkflowApproval[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("lead.created");
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const canManage = role === "owner" || role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await callWorkflowApi<{ workflows: WorkflowRecord[]; runs: WorkflowRun[]; approvals: WorkflowApproval[]; queue: QueueItem[] }>(organizationId, "GET");
      setWorkflows(result.workflows ?? []);
      setRuns(result.runs ?? []);
      setApprovals(result.approvals ?? []);
      setQueue(result.queue ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load workflows.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  function openForm(mode: FormMode, workflow?: WorkflowRecord) {
    setError("");
    setNotice("");
    setFormMode(mode);
    setEditingWorkflow(mode === "create" ? null : workflow ?? null);
    setName(mode === "create" ? "" : `${workflow?.name ?? "Workflow"}${mode === "duplicate" ? " copy" : ""}`);
    setDescription(workflow?.description ?? "");
    setTriggerEvent(workflow?.definition?.trigger?.event_type ?? "lead.created");
    setSteps((workflow?.definition?.steps ?? starterDefinition.steps).map(step => ({ ...step })));
    setShowForm(true);
  }

  function updateStep(index: number, patch: Partial<WorkflowStep>) {
    setSteps(current => current.map((step, i) => i === index ? { ...step, ...patch } : step));
  }

  function changeStepType(index: number, type: StepType) {
    const replacement = newStep(type);
    setSteps(current => current.map((step, i) => i === index ? replacement : step));
  }

  async function saveWorkflow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!name.trim() || name.trim().length > 120) {
      setError("Enter a workflow name between 1 and 120 characters.");
      return;
    }
    if (!/^[a-z0-9][a-z0-9._-]{1,119}$/.test(triggerEvent)) {
      setError("Choose a valid event trigger. Use lowercase letters, numbers, dots, underscores or hyphens.");
      return;
    }
    if (steps.length > 25) {
      setError("A workflow can contain no more than 25 steps.");
      return;
    }
    const seen = new Set<string>();
    for (const [index, step] of steps.entries()) {
      if (!step.id || seen.has(step.id)) {
        setError(`Step ${index + 1} has an invalid or duplicate identifier. Remove and re-add that step.`);
        return;
      }
      seen.add(step.id);
      if (step.type === "event.emit" && !/^[a-z0-9][a-z0-9._-]{1,119}$/.test(step.event_type ?? "")) {
        setError(`Enter a valid event name for step ${index + 1}.`);
        return;
      }
      if (step.type === "approval.request" && !(step.action_type ?? "").trim()) {
        setError(`Enter an approval action for step ${index + 1}.`);
        return;
      }
    }

    const definition: WorkflowDefinition = {
      trigger: { event_type: triggerEvent },
      steps: steps.map(step => step.type === "event.emit"
        ? { id: step.id, type: step.type, event_type: step.event_type, payload: {} }
        : step.type === "task.create"
          ? { id: step.id, type: step.type, payload: { title: String(step.payload?.title ?? "").trim(), description: String(step.payload?.description ?? "").trim(), priority: String(step.payload?.priority ?? "normal"), assign_to_lead_owner: step.payload?.assign_to_lead_owner === true, use_event_customer: step.payload?.use_event_customer === true } }
          : { id: step.id, type: step.type, action_type: step.action_type?.trim() || "workflow.approval", reason: step.reason?.trim() || "Approval required", expires_in_seconds: Math.min(2592000, Math.max(60, Number(step.expires_in_seconds) || 86400)), payload: {} }),
    };

    setSaving(true);
    try {
      if (formMode === "edit" && editingWorkflow) {
        await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "PATCH", {
          id: editingWorkflow.id,
          expected_version: editingWorkflow.version,
          name: name.trim(),
          description: description.trim() || null,
          trigger_type: "event",
          definition,
          is_enabled: false,
        });
        setNotice("Workflow updated and versioned. It is disabled until you review and enable the new version.");
      } else {
        await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "POST", {
          name: name.trim(),
          description: description.trim() || null,
          trigger_type: "event",
          is_enabled: false,
          definition,
        });
        setNotice(formMode === "duplicate"
          ? "Workflow duplicated as a new disabled definition."
          : "Workflow created as a disabled definition. Review it before enabling.");
      }
      setShowForm(false);
      setEditingWorkflow(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save workflow.");
    } finally {
      setSaving(false);
    }
  }

  async function decideApproval(approval: WorkflowApproval, decision: "approved" | "rejected") {
    setError(""); setNotice(""); setSaving(true);
    try { await callWorkflowApi(organizationId,"PATCH",{action:"approval.decide",approval_id:approval.id,decision}); setNotice(`Approval ${decision}.`); await load(); }
    catch(err){setError(err instanceof Error?err.message:"Could not decide approval.");}
    finally{setSaving(false);}
  }

  async function toggleWorkflow(workflow: WorkflowRecord) {
    setError("");
    setNotice("");
    setSaving(true);
    try {
      await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "PATCH", {
        id: workflow.id,
        expected_version: workflow.version,
        is_enabled: !workflow.is_enabled,
      });
      setNotice(`“${workflow.name}” ${workflow.is_enabled ? "disabled" : "enabled"}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update workflow.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section data-testid="meridian-workflow-manager" className="mt-7 space-y-5">
      <div className="panel p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow">Stage 5.2 · Workflow management</p>
            <h2 className="mt-1 font-display text-xl font-semibold">Business workflows</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">Create and manage event-driven workflows for this workspace. New and edited versions stay disabled until deliberately enabled.</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button onClick={() => void load()} disabled={loading || saving} aria-label="Refresh workflows" className="rounded-lg border border-line p-2.5 text-muted hover:bg-canvas disabled:opacity-50"><RefreshCw size={15}/></button>
            {canManage && <button onClick={() => openForm("create")} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>Create workflow</button>}
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-surface-soft p-3"><p className="text-[10px] text-muted">Total workflows</p><p className="mt-1 text-xl font-semibold tabular-nums">{workflows.length}</p></div>
          <div className="rounded-xl bg-surface-soft p-3"><p className="text-[10px] text-muted">Enabled</p><p className="mt-1 text-xl font-semibold tabular-nums">{workflows.filter(item => item.is_enabled).length}</p></div>
          <div className="rounded-xl bg-surface-soft p-3"><p className="text-[10px] text-muted">Draft / disabled</p><p className="mt-1 text-xl font-semibold tabular-nums">{workflows.filter(item => !item.is_enabled).length}</p></div>
        </div>
        {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-[#D8A18D] bg-[#F8E9E1] px-3 py-2.5 text-xs text-[#843E2C]"><AlertCircle size={14} className="mt-0.5 shrink-0"/><span>{error}</span></div>}
        {notice && <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface-soft px-3 py-2.5 text-xs text-ink"><Check size={14} className="mt-0.5 shrink-0"/><span>{notice}</span></div>}
      </div>

      {showForm && canManage && (
        <form onSubmit={saveWorkflow} className="panel space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{formMode === "edit" ? "Modify definition" : formMode === "duplicate" ? "Create from existing" : "New automation"}</p>
              <h3 className="mt-1 font-display text-xl font-semibold">{formMode === "edit" ? "Edit workflow" : formMode === "duplicate" ? "Duplicate workflow" : "Build a workflow"}</h3>
              <p className="mt-1 text-xs text-muted">Configure the trigger and actions below. No JSON editing required.</p>
            </div>
            <button type="button" onClick={() => setShowForm(false)} aria-label="Close workflow editor" className="rounded-lg border border-line p-2 text-muted hover:bg-canvas"><X size={15}/></button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>Workflow name
              <input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. New lead review" className={inputClass}/>
            </label>
            <label className={labelClass}>Description
              <input maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What outcome should this workflow produce?" className={inputClass}/>
            </label>
          </div>

          <div className="rounded-xl border border-line p-4">
            <div className="flex items-center gap-2"><GitBranch size={15} className="text-accent"/><p className="text-xs font-semibold">1. When should it start?</p></div>
            <label className={`${labelClass} mt-3`}>Business event
              <select value={triggerEvent} onChange={event => setTriggerEvent(event.target.value)} className={inputClass}>
                {eventChoices.map(choice => <option key={choice.value} value={choice.value}>{choice.label} · {choice.value}</option>)}
              </select>
            </label>
            <p className="mt-2 text-[10px] leading-5 text-muted">Only currently supported business events are offered here. Additional event sources will appear when their domain-event contracts are implemented and verified.</p>
          </div>

          <div className="rounded-xl border border-line p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div><p className="text-xs font-semibold">2. What should Meridian do?</p><p className="mt-1 text-[10px] text-muted">Actions execute in order. Up to 25 steps per workflow.</p></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setSteps(current => [...current, newStep("event.emit")])} disabled={steps.length >= 25} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[10px] font-semibold hover:bg-canvas disabled:opacity-40"><Plus size={12}/>Emit event</button>
                <button type="button" onClick={() => setSteps(current => [...current, newStep("approval.request")])} disabled={steps.length >= 25} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[10px] font-semibold hover:bg-canvas disabled:opacity-40"><Plus size={12}/>Request approval</button>\n                <button type="button" onClick={() => setSteps(current => [...current, newStep("task.create")])} disabled={steps.length >= 25} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[10px] font-semibold hover:bg-canvas disabled:opacity-40"><Plus size={12}/>Create task</button>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {steps.map((step, index) => (
                <div key={step.id} className="rounded-xl bg-surface-soft p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-canvas text-[10px] font-semibold">{index + 1}</span><p className="text-xs font-semibold">{step.type === "event.emit" ? "Emit a business event" : step.type === "approval.request" ? "Pause for approval" : "Create a business task"}</p></div>
                    <button type="button" onClick={() => setSteps(current => current.filter((_, i) => i !== index))} aria-label={`Remove step ${index + 1}`} className="rounded-lg p-2 text-muted hover:bg-canvas"><X size={14}/></button>
                  </div>
                  <label className={`${labelClass} mt-3`}>Action type
                    <select value={step.type} onChange={event => changeStepType(index, event.target.value as StepType)} className={inputClass}>
                      <option value="event.emit">Emit business event</option>
                      <option value="approval.request">Request approval</option>\n                      <option value="task.create">Create business task</option>
                    </select>
                  </label>
                  {step.type === "event.emit" ? (
                    <label className={`${labelClass} mt-3`}>Event name
                      <input required maxLength={120} value={step.event_type ?? ""} onChange={event => updateStep(index, { event_type: event.target.value })} placeholder="e.g. lead.review_requested" className={inputClass}/>
                    </label>
                  ) : step.type === "task.create" ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>Task title<input required maxLength={240} value={String(step.payload?.title ?? "")} onChange={event => updateStep(index,{payload:{...step.payload,title:event.target.value}})} className={inputClass}/></label>
                      <label className={labelClass}>Priority<select value={String(step.payload?.priority ?? "normal")} onChange={event => updateStep(index,{payload:{...step.payload,priority:event.target.value}})} className={inputClass}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                      <label className={labelClass}>Task description<input maxLength={4000} value={String(step.payload?.description ?? "")} onChange={event => updateStep(index,{payload:{...step.payload,description:event.target.value}})} className={inputClass}/></label>
                      <div className="space-y-2 pt-2"><label className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={step.payload?.assign_to_lead_owner===true} onChange={event=>updateStep(index,{payload:{...step.payload,assign_to_lead_owner:event.target.checked}})}/>Assign to lead owner when available</label><label className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={step.payload?.use_event_customer===true} onChange={event=>updateStep(index,{payload:{...step.payload,use_event_customer:event.target.checked}})}/>Link event customer when available</label></div>
                    </div>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>Approval action
                        <input required maxLength={120} value={step.action_type ?? ""} onChange={event => updateStep(index, { action_type: event.target.value })} placeholder="workflow.approval" className={inputClass}/>
                      </label>
                      <label className={labelClass}>Approval expiry
                        <select value={String(step.expires_in_seconds ?? 86400)} onChange={event => updateStep(index, { expires_in_seconds: Number(event.target.value) })} className={inputClass}>
                          <option value="3600">1 hour</option><option value="86400">24 hours</option><option value="259200">3 days</option><option value="604800">7 days</option>
                        </select>
                      </label>
                      <label className={`${labelClass} sm:col-span-2`}>Reason shown to approver
                        <input maxLength={2000} value={step.reason ?? ""} onChange={event => updateStep(index, { reason: event.target.value })} placeholder="Explain what needs approval" className={inputClass}/>
                      </label>
                    </div>
                  )}
                </div>
              ))}
              {!steps.length && <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center"><p className="text-xs font-medium">No actions added</p><p className="mt-1 text-[10px] text-muted">Add an event action or approval step to define what this workflow does.</p></div>}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
            <p className="flex items-center gap-2 text-[10px] leading-5 text-muted"><ShieldCheck size={14} className="shrink-0"/>Saved as disabled. Enabling is a separate, deliberate action.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button>
              <button disabled={saving || !steps.length} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-50">{saving ? <LoaderCircle className="animate-spin" size={14}/> : <Check size={14}/>}Save workflow</button>
            </div>
          </div>
        </form>
      )}

      <div className="panel p-5 sm:p-6">
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="panel p-5 sm:p-6"><p className="eyebrow">Execution monitoring</p><h3 className="mt-1 font-display text-lg font-semibold">Recent workflow runs</h3><div className="mt-4 space-y-3">
          {runs.length ? runs.slice(0,12).map(run=>{const workflow=workflows.find(item=>item.id===run.workflow_id);const completed=Array.isArray(run.output_snapshot?.completed_steps)?run.output_snapshot.completed_steps as Array<Record<string,unknown>>:[];return <article key={run.id} className="rounded-lg border border-line p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold">{workflow?.name??"Workflow run"}</p><span className="rounded-full bg-surface-soft px-2 py-1 text-[10px]">{run.status.replaceAll("_"," ")}</span></div><p className="mt-1 text-[10px] text-muted">{new Date(run.created_at).toLocaleString()} · {completed.length} completed step(s) · {run.attempt_count} attempt(s)</p>{completed.map((step,index)=><p key={String(step.id??index)} className="mt-1 text-[10px] text-muted">• {String(step.type)} — {String(step.status)}{step.task_id?` · task ${String(step.task_id).slice(0,8)}`:""}</p>)}{run.last_error&&<p className="mt-2 text-[10px] text-[#A34831]">Failure: {run.last_error}</p>}</article>}) : <p className="py-8 text-center text-xs text-muted">No workflow runs yet. Runs appear after a matching event.</p>}
        </div></div>
        <div className="panel p-5 sm:p-6"><p className="eyebrow">Human review</p><h3 className="mt-1 font-display text-lg font-semibold">Approval inbox</h3><div className="mt-4 space-y-3">
          {approvals.length ? approvals.slice(0,12).map(approval=><article key={approval.id} className="rounded-lg border border-line p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold">{approval.action_type}</p><span className="rounded-full bg-surface-soft px-2 py-1 text-[10px]">{approval.status}</span></div><p className="mt-1 text-[11px] text-muted">{approval.reason||"Approval requested"} · {new Date(approval.created_at).toLocaleString()}</p>{approval.status==="pending"&&canManage&&<div className="mt-3 flex gap-2"><button disabled={saving} onClick={()=>void decideApproval(approval,"approved")} className="rounded-lg bg-ink px-3 py-2 text-[10px] font-semibold text-canvas disabled:opacity-50">Approve</button><button disabled={saving} onClick={()=>void decideApproval(approval,"rejected")} className="rounded-lg border border-line px-3 py-2 text-[10px] font-semibold disabled:opacity-50">Reject</button></div>}</article>) : <p className="py-8 text-center text-xs text-muted">No approval requests yet.</p>}
        </div></div>
      </div>
      <div className="panel p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="eyebrow">Queue health</p><h3 className="mt-1 font-display text-lg font-semibold">Recent execution jobs</h3></div><span className="text-[10px] text-muted">{queue.filter(job=>job.status==="queued"||job.status==="running").length} active</span></div><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{["queued","running","succeeded","failed"].map(status=><div key={status} className="rounded-lg bg-surface-soft p-3"><p className="text-[10px] capitalize text-muted">{status}</p><p className="mt-1 text-lg font-semibold tabular-nums">{queue.filter(job=>job.status===status).length}</p></div>)}</div>{queue.some(job=>job.status==="failed")&&<div className="mt-3 space-y-2">{queue.filter(job=>job.status==="failed").slice(0,5).map(job=><p key={job.id} className="text-[10px] text-[#A34831]">{job.job_type}: {job.last_error||"Execution failed"}</p>)}</div>}</div>

        <div className="flex items-center justify-between"><div><p className="eyebrow">Workspace library</p><h3 className="mt-1 font-display text-lg font-semibold">Workflow definitions</h3></div><span className="text-[10px] text-muted">{workflows.length} total</span></div>
        {loading ? <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted"><LoaderCircle className="animate-spin" size={15}/>Loading workflows…</div>
        : workflows.length ? <div className="mt-4 divide-y divide-line">
          {workflows.map(workflow => (
            <article key={workflow.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-semibold">{workflow.name}</h4><span className={`rounded-full px-2.5 py-1 text-[10px] ${workflow.is_enabled ? "bg-[#E4EEE5] text-[#3D6848]" : "bg-surface-soft text-muted"}`}>{workflow.is_enabled ? "Enabled" : "Disabled"}</span></div>
                <p className="mt-1 text-xs text-muted">{workflow.description || "No description"}</p>
                <p className="mt-2 text-[10px] text-muted">Starts on <code>{workflow.definition?.trigger?.event_type ?? workflow.trigger_type}</code> · {workflow.definition?.steps?.length ?? 0} action(s) · Version {workflow.version} · Updated {new Date(workflow.updated_at).toLocaleDateString()}</p>
              </div>
              {canManage && <div className="flex flex-wrap gap-2">
                <button disabled={saving} onClick={() => openForm("edit", workflow)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50"><Pencil size={12}/>Edit</button>
                <button disabled={saving} onClick={() => openForm("duplicate", workflow)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50"><Copy size={12}/>Duplicate</button>
                <button disabled={saving} onClick={() => void toggleWorkflow(workflow)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50"><Power size={12}/>{workflow.is_enabled ? "Disable" : "Enable"}</button>
              </div>}
            </article>
          ))}
        </div> : <div className="py-12 text-center"><Workflow size={24} className="mx-auto text-muted"/><p className="mt-3 text-xs font-medium">No workflows yet</p><p className="mt-1 text-[11px] text-muted">Create the first workflow to automate a business process.</p>{canManage && <button onClick={() => openForm("create")} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[11px] font-semibold text-[#FFF8F2]"><Plus size={13}/>Create first workflow</button>}</div>}
        {!canManage && <p className="mt-4 border-t border-line pt-3 text-[10px] text-muted">Your workspace role is read-only for workflow management. Ask an owner or admin to make changes.</p>}
      </div>
    </section>
  );
}
