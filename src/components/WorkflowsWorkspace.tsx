import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { CheckCircle2, LoaderCircle, PauseCircle, PlayCircle, Plus, Workflow, XCircle } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

type Definition = {
  id: string;
  name: string;
  description: string | null;
  is_enabled: boolean;
  version: number;
  definition: { trigger?: { event_type?: string }; steps?: Array<{ id?: string; type?: string }> };
  created_at: string;
};
type Run = { id: string; workflow_id: string | null; status: string; last_error: string | null; created_at: string; finished_at: string | null };
type Approval = { id: string; action_type: string; reason: string | null; expires_at: string | null; status: string; created_at: string };
type Task = { id: string; title: string; status: string; priority: string; due_at: string | null; created_at: string };

const priorities = ["low", "normal", "high", "urgent"];
const runLabels: Record<string, string> = {
  queued: "Queued", running: "Running", waiting_approval: "Waiting for approval",
  succeeded: "Completed", failed: "Failed", cancelled: "Cancelled"
};

function stamp(value: string) {
  return new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function WorkflowsWorkspace({ client, workspace, session }: Props) {
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [taskTitle, setTaskTitle] = useState("Follow up with new lead");
  const [taskDescription, setTaskDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [assignToOwner, setAssignToOwner] = useState(true);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approvalReason, setApprovalReason] = useState("Confirm this lead should receive follow-up.");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [defs, runRes, apprRes, taskRes] = await Promise.all([
        client.from("workflow_definitions").select("id,name,description,is_enabled,version,definition,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }),
        client.from("workflow_runs").select("id,workflow_id,status,last_error,created_at,finished_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(15),
        client.from("approvals").select("id,action_type,reason,expires_at,status,created_at").eq("organization_id", workspace.id).eq("status", "pending").order("created_at", { ascending: false }),
        client.from("tasks").select("id,title,status,priority,due_at,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(10)
      ]);
      const failure = defs.error ?? runRes.error ?? apprRes.error ?? taskRes.error;
      if (failure) setError(failure.message);
      setDefinitions((defs.data ?? []) as unknown as Definition[]);
      setRuns((runRes.data ?? []) as Run[]);
      setApprovals((apprRes.data ?? []) as Approval[]);
      setTasks((taskRes.data ?? []) as Task[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  async function createWorkflow(event: FormEvent) {
    event.preventDefault();
    if (!canManage || name.trim().length < 2 || taskTitle.trim().length < 2) return;
    const steps: Array<Record<string, unknown>> = [];
    if (needsApproval) {
      steps.push({
        id: "approve-follow-up",
        type: "approval.request",
        reason: approvalReason.trim().slice(0, 2000) || "Approve follow-up task",
        action_type: "workflow.lead_follow_up",
        payload: {},
        expires_in_seconds: 86400
      });
    }
    steps.push({
      id: "create-follow-up-task",
      type: "task.create",
      payload: {
        title: taskTitle.trim().slice(0, 240),
        description: taskDescription.trim().slice(0, 4000) || null,
        priority,
        assign_to_lead_owner: assignToOwner,
        use_event_customer: false
      }
    });
    setBusy(true); setError(""); setNotice("");
    const { error: insertError } = await client.from("workflow_definitions").insert({
      organization_id: workspace.id,
      name: name.trim(),
      description: description.trim() || null,
      trigger_type: "event",
      definition: { trigger: { event_type: "lead.created" }, steps },
      is_enabled: true,
      version: 1,
      created_by: session.user.id
    });
    setBusy(false);
    if (insertError) { setError(insertError.message); return; }
    setName(""); setDescription(""); setShowForm(false);
    setNotice("Workflow saved and switched on. New leads will now run it.");
    await load();
  }

  async function toggleWorkflow(definition: Definition) {
    if (!canManage) return;
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await client.from("workflow_definitions")
      .update({ is_enabled: !definition.is_enabled, updated_at: new Date().toISOString() })
      .eq("id", definition.id);
    setBusy(false);
    if (updateError) setError(updateError.message);
    else { setNotice(definition.is_enabled ? "Workflow paused." : "Workflow switched on."); await load(); }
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

  const definitionName = (id: string | null) => definitions.find(item => item.id === id)?.name ?? "Workflow";

  return (
    <div className="mt-7 space-y-5">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <section className="panel p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow">Automation</p>
            <h2 className="mt-1 font-display text-xl font-semibold">Your workflows</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-muted">When a new lead is captured, a workflow can create a follow-up task, optionally after someone approves it. Workflows run in the background, usually within a minute.</p>
          </div>
          {canManage ? (
            <button onClick={() => setShowForm(v => !v)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>New workflow</button>
          ) : (
            <span className="text-[11px] text-muted">Only owners and admins can create or change workflows.</span>
          )}
        </div>

        {showForm && canManage && (
          <form onSubmit={createWorkflow} className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4 sm:grid-cols-2">
            <label className="text-[11px] font-medium">Workflow name<input required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="New lead follow-up" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium">When<select disabled className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"><option>A new lead is captured</option></select></label>
            <label className="text-[11px] font-medium sm:col-span-2">Description<input maxLength={500} value={description} onChange={e => setDescription(e.target.value)} placeholder="What this workflow is for" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium sm:col-span-2">Task to create<input required minLength={2} maxLength={240} value={taskTitle} onChange={e => setTaskTitle(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium sm:col-span-2">Task details<textarea maxLength={4000} rows={2} value={taskDescription} onChange={e => setTaskDescription(e.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
            <label className="text-[11px] font-medium">Priority<select value={priority} onChange={e => setPriority(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs">{priorities.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
            <div className="flex flex-col justify-end gap-2 text-[11px]">
              <label className="flex items-center gap-2"><input type="checkbox" checked={assignToOwner} onChange={e => setAssignToOwner(e.target.checked)}/>Assign to the lead's owner</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={needsApproval} onChange={e => setNeedsApproval(e.target.checked)}/>Ask for approval before creating the task</label>
            </div>
            {needsApproval && (
              <label className="text-[11px] font-medium sm:col-span-2">Approval request<input maxLength={2000} value={approvalReason} onChange={e => setApprovalReason(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <button disabled={busy || name.trim().length < 2} className="rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-60">{busy ? "Saving…" : "Save and switch on"}</button>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button>
            </div>
          </form>
        )}

        <div className="mt-5 divide-y divide-line">
          {definitions.map(item => (
            <div key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2"><Workflow size={15} className="text-accent-strong"/><p className="truncate text-xs font-semibold">{item.name}</p></div>
                <p className="mt-1 text-[10px] text-muted">When a lead is captured · {item.definition.steps?.length ?? 0} step{(item.definition.steps?.length ?? 0) === 1 ? "" : "s"}{item.definition.steps?.some(s => s.type === "approval.request") ? " · approval required" : ""}</p>
                {item.description && <p className="mt-1 text-[10px] text-muted">{item.description}</p>}
              </div>
              <div className="flex items-center gap-3">
                <span className={"rounded-full px-2.5 py-1 text-[10px] " + (item.is_enabled ? "bg-surface-soft text-accent-strong" : "bg-surface-soft text-muted")}>{item.is_enabled ? "On" : "Paused"}</span>
                {canManage && (
                  <button disabled={busy} onClick={() => toggleWorkflow(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-60">
                    {item.is_enabled ? <PauseCircle size={14}/> : <PlayCircle size={14}/>}{item.is_enabled ? "Pause" : "Switch on"}
                  </button>
                )}
              </div>
            </div>
          ))}
          {!definitions.length && <p className="py-8 text-center text-xs leading-5 text-muted">{loading ? "Loading workflows…" : "No workflows yet. Create one to start automating follow-up from new leads."}</p>}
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
            {runs.map(run => (
              <div key={run.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{definitionName(run.workflow_id)}</p>
                  <p className="mt-1 text-[10px] text-muted">{stamp(run.created_at)}</p>
                  {run.last_error && <p className="mt-1 text-[10px] text-[#843E2C]">{run.last_error}</p>}
                </div>
                <span className="shrink-0 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] text-muted">{runLabels[run.status] ?? run.status}</span>
              </div>
            ))}
            {!runs.length && <p className="py-6 text-center text-xs text-muted">No runs yet. A run appears each time a lead matches an active workflow.</p>}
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
