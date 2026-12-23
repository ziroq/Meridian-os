import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { CheckCircle2, ChevronDown, ChevronRight, Globe, LoaderCircle, ListChecks, PauseCircle, PlayCircle, Plus, ShieldQuestion, Workflow, XCircle } from "lucide-react";
import WorkflowBuilder, { triggerLabel, type Definition, type Step } from "./WorkflowBuilder";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

type DefinitionRow = {
  id: string;
  name: string;
  description: string | null;
  is_enabled: boolean;
  version: number;
  definition: Definition;
  created_at: string;
};

type CompletedStep = {
  id: string;
  type: string;
  status: string;
  http_status?: number;
  task_id?: string;
  duplicate?: boolean;
};

type Run = {
  id: string;
  workflow_id: string | null;
  status: string;
  last_error: string | null;
  created_at: string;
  finished_at: string | null;
  output_snapshot: { completed_steps?: CompletedStep[]; waiting_step_index?: number } | null;
};

type Approval = { id: string; action_type: string; reason: string | null; expires_at: string | null; status: string; created_at: string };
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null; created_at: string };

const runLabels: Record<string, string> = {
  queued: "Queued", running: "Running", waiting_approval: "Waiting for approval",
  succeeded: "Completed", failed: "Failed", cancelled: "Cancelled"
};

const stepLabels: Record<string, string> = {
  "task.create": "Created a task",
  "webhook.call": "Called a webhook",
  "approval.request": "Approval granted",
  "event.emit": "Recorded an event"
};

function stamp(value: string) {
  return new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}
function lineageOf(row: DefinitionRow) {
  return row.definition.lineage ?? row.id;
}
function triggerOf(row: DefinitionRow) {
  return row.definition.trigger?.event_type ?? "lead.created";
}

function StepLine({ step }: { step: CompletedStep }) {
  const icon = step.type === "webhook.call" ? <Globe size={13}/> : step.type === "approval.request" ? <ShieldQuestion size={13}/> : <ListChecks size={13}/>;
  let detail = "";
  if (step.type === "webhook.call" && step.http_status) detail = "Responded " + step.http_status;
  if (step.type === "task.create") detail = step.duplicate ? "Already created earlier" : "New task";
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-canvas px-3 py-2">
      <div className="flex items-center gap-2 text-xs"><span className="text-accent-strong">{icon}</span>{stepLabels[step.type] ?? step.type}</div>
      <div className="flex items-center gap-2">
        {detail && <span className="text-[10px] text-muted">{detail}</span>}
        <span className="rounded-full bg-surface-soft px-2 py-0.5 text-[10px] text-muted">{step.status === "succeeded" || step.status === "approved" ? "Done" : step.status}</span>
      </div>
    </div>
  );
}

export default function WorkflowsWorkspace({ client, workspace, session }: Props) {
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [rows, setRows] = useState<DefinitionRow[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<DefinitionRow | null>(null);
  const [openRunId, setOpenRunId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [defs, runRes, apprRes, taskRes] = await Promise.all([
        client.from("workflow_definitions").select("id,name,description,is_enabled,version,definition,created_at").eq("organization_id", workspace.id).order("version", { ascending: false }),
        client.from("workflow_runs").select("id,workflow_id,status,last_error,created_at,finished_at,output_snapshot").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(15),
        client.from("approvals").select("id,action_type,reason,expires_at,status,created_at").eq("organization_id", workspace.id).eq("status", "pending").order("created_at", { ascending: false }),
        client.from("tasks").select("id,title,status,priority,due_at,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(10)
      ]);
      const failure = defs.error ?? runRes.error ?? apprRes.error ?? taskRes.error;
      if (failure) setError(failure.message);
      setRows((defs.data ?? []) as unknown as DefinitionRow[]);
      setRuns((runRes.data ?? []) as unknown as Run[]);
      setApprovals((apprRes.data ?? []) as Approval[]);
      setTasks((taskRes.data ?? []) as Task[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  // Show only the newest version of each workflow.
  const latest: DefinitionRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const key = lineageOf(row);
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push(row);
  }

  const definitionName = (id: string | null) => rows.find(item => item.id === id)?.name ?? "Workflow";

  function openNew() {
    setEditing(null);
    setBuilderOpen(true);
    setError(""); setNotice("");
  }
  function openEdit(row: DefinitionRow) {
    setEditing(row);
    setBuilderOpen(true);
    setError(""); setNotice("");
  }

  async function saveWorkflow(input: { name: string; description: string | null; trigger: string; steps: Step[] }) {
    if (!canManage) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (!editing) {
        const lineage = crypto.randomUUID();
        const { error: insertError } = await client.from("workflow_definitions").insert({
          organization_id: workspace.id,
          name: input.name,
          description: input.description,
          trigger_type: "event",
          definition: { trigger: { event_type: input.trigger }, steps: input.steps, lineage },
          is_enabled: true,
          version: 1,
          created_by: session.user.id
        });
        if (insertError) throw insertError;
        setNotice("Workflow saved and switched on. It will run when " + triggerLabel(input.trigger).toLowerCase() + ".");
      } else {
        const lineage = lineageOf(editing);
        const nextDefinition: Definition = { trigger: { event_type: input.trigger }, steps: input.steps, lineage };
        if (editing.is_enabled) {
          // Pause the running version, then publish the new one as the next version.
          const { error: pauseError } = await client.from("workflow_definitions").update({ is_enabled: false }).eq("id", editing.id);
          if (pauseError) throw pauseError;
          const { error: insertError } = await client.from("workflow_definitions").insert({
            organization_id: workspace.id,
            name: input.name,
            description: input.description,
            trigger_type: "event",
            definition: nextDefinition,
            is_enabled: true,
            version: editing.version + 1,
            created_by: session.user.id
          });
          if (insertError) {
            // Restore the previous version so the workflow is never left switched off by a failed save.
            await client.from("workflow_definitions").update({ is_enabled: true }).eq("id", editing.id);
            throw insertError;
          }
          setNotice("New version " + (editing.version + 1) + " is switched on. Work already in progress keeps its original version.");
        } else {
          const { error: updateError } = await client.from("workflow_definitions").update({
            name: input.name,
            description: input.description,
            definition: nextDefinition,
            version: editing.version + 1,
            updated_at: new Date().toISOString()
          }).eq("id", editing.id);
          if (updateError) throw updateError;
          setNotice("Workflow updated as version " + (editing.version + 1) + ". It is still paused.");
        }
      }
      setBuilderOpen(false);
      setEditing(null);
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleWorkflow(row: DefinitionRow) {
    if (!canManage) return;
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await client.from("workflow_definitions")
      .update({ is_enabled: !row.is_enabled, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    setBusy(false);
    if (updateError) setError(updateError.message);
    else { setNotice(row.is_enabled ? "Workflow paused." : "Workflow switched on."); await load(); }
  }

  async function decideApproval(approval: Approval, decision: "approved" | "rejected") {
    setBusy(true); setError(""); setNotice("");
    const { error: rpcError } = await client.rpc("decide_my_workflow_approval", {
      p_approval_id: approval.id, p_decision: decision, p_note: null
    });
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else { setNotice(decision === "approved" ? "Approved. The workflow resumes within about a minute." : "Rejected. The workflow has been stopped."); await load(); }
  }

  if (builderOpen) {
    return (
      <div className="mt-7 space-y-5">
        {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}</div>}
        <WorkflowBuilder
          key={editing?.id ?? "new"}
          initialName={editing?.name ?? ""}
          initialDescription={editing?.description ?? ""}
          initialTrigger={editing ? triggerOf(editing) : "lead.created"}
          initialSteps={editing?.definition.steps ?? [{ id: "task-" + crypto.randomUUID().slice(0, 8), type: "task.create", payload: { title: "Follow up with new lead", description: null, priority: "normal", assign_to_lead_owner: true, use_event_customer: false } }]}
          saving={busy}
          onCancel={() => { setBuilderOpen(false); setEditing(null); setError(""); }}
          onSave={saveWorkflow}
        />
      </div>
    );
  }

  return (
    <div className="mt-7 space-y-5">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <section className="panel p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow">Automation</p>
            <h2 className="mt-1 font-display text-xl font-semibold">Your workflows</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-muted">Choose what starts a workflow, then build the steps on the canvas. It runs in the background, usually within a minute.</p>
          </div>
          {canManage ? (
            <button onClick={openNew} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>New workflow</button>
          ) : (
            <span className="text-[11px] text-muted">Only owners and admins can create or change workflows.</span>
          )}
        </div>

        <div className="mt-5 divide-y divide-line">
          {latest.map(item => {
            const steps = item.definition.steps ?? [];
            return (
              <div key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><Workflow size={15} className="text-accent-strong"/><p className="truncate text-xs font-semibold">{item.name}</p></div>
                  <p className="mt-1 text-[10px] text-muted">Version {item.version} · When {triggerLabel(triggerOf(item)).toLowerCase()} · {steps.length} step{steps.length === 1 ? "" : "s"}{steps.some(s => s.type === "approval.request") ? " · approval first" : ""}</p>
                  {item.description && <p className="mt-1 text-[10px] text-muted">{item.description}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={"rounded-full px-2.5 py-1 text-[10px] " + (item.is_enabled ? "bg-surface-soft text-accent-strong" : "bg-surface-soft text-muted")}>{item.is_enabled ? "On" : "Paused"}</span>
                  {canManage && (
                    <>
                      <button disabled={busy} onClick={() => openEdit(item)} className="rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-60">Edit</button>
                      <button disabled={busy} onClick={() => toggleWorkflow(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-60">
                        {item.is_enabled ? <PauseCircle size={14}/> : <PlayCircle size={14}/>}{item.is_enabled ? "Pause" : "Switch on"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {!latest.length && <p className="py-8 text-center text-xs leading-5 text-muted">{loading ? "Loading workflows…" : "No workflows yet. Create one to automate follow-up and admin from your business events."}</p>}
        </div>
      </section>

      <section className="panel p-5">
        <p className="eyebrow">Approvals</p>
        <h2 className="mt-1 font-display text-xl font-semibold">Waiting for a decision</h2>
        <div className="mt-4 divide-y divide-line">
          {approvals.map(item => (
            <div key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold">{item.reason ?? "Approval requested"}</p>
                <p className="mt-1 text-[10px] text-muted">Requested {stamp(item.created_at)}{item.expires_at ? " · expires " + stamp(item.expires_at) : ""}</p>
              </div>
              {canManage ? (
                <div className="flex gap-2">
                  <button disabled={busy} onClick={() => decideApproval(item, "approved")} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-60"><CheckCircle2 size={14}/>Approve</button>
                  <button disabled={busy} onClick={() => decideApproval(item, "rejected")} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold disabled:opacity-60"><XCircle size={14}/>Reject</button>
                </div>
              ) : <span className="text-[10px] text-muted">Awaiting an owner or admin</span>}
            </div>
          ))}
          {!approvals.length && <p className="py-6 text-center text-xs text-muted">Nothing is waiting for approval.</p>}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-5">
          <p className="eyebrow">Run history</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Recent runs</h2>
          <div className="mt-4 divide-y divide-line">
            {runs.map(run => {
              const isOpen = openRunId === run.id;
              const steps = run.output_snapshot?.completed_steps ?? [];
              return (
                <div key={run.id} className="py-3">
                  <button onClick={() => setOpenRunId(isOpen ? null : run.id)} className="flex w-full items-start justify-between gap-3 text-left">
                    <div className="flex min-w-0 items-start gap-2">
                      {isOpen ? <ChevronDown size={14} className="mt-0.5 shrink-0 text-muted"/> : <ChevronRight size={14} className="mt-0.5 shrink-0 text-muted"/>}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{definitionName(run.workflow_id)}</p>
                        <p className="mt-1 text-[10px] text-muted">{stamp(run.created_at)}{steps.length ? " · " + steps.length + " step" + (steps.length === 1 ? "" : "s") + " done" : ""}</p>
                        {run.last_error && <p className="mt-1 text-[10px] text-[#843E2C]">{run.last_error}</p>}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] text-muted">{runLabels[run.status] ?? run.status}</span>
                  </button>
                  {isOpen && (
                    <div className="mt-3 space-y-2 pl-6">
                      {steps.length ? steps.map((step, index) => <StepLine key={step.id + index} step={step}/>) : (
                        <p className="text-[10px] text-muted">No steps have finished yet for this run.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {!runs.length && <p className="py-6 text-center text-xs text-muted">No runs yet. A run appears each time a business event matches an active workflow.</p>}
          </div>
        </section>

        <section className="panel p-5">
          <p className="eyebrow">Tasks</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Open work</h2>
          <div className="mt-4 divide-y divide-line">
            {tasks.map(task => (
              <div key={task.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="truncate text-xs font-semibold">{task.title}</p><p className="mt-1 text-[10px] text-muted">{stamp(task.created_at)}</p></div>
                <span className="shrink-0 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] capitalize text-muted">{task.priority} · {task.status}</span>
              </div>
            ))}
            {!tasks.length && <p className="py-6 text-center text-xs text-muted">No tasks yet.</p>}
          </div>
        </section>
      </div>
      {busy && <div className="flex items-center gap-2 text-[11px] text-muted"><LoaderCircle className="animate-spin" size={13}/>Working…</div>}
    </div>
  );
}
