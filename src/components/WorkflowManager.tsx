import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Check, ChevronDown, LoaderCircle, Plus, RefreshCw, Workflow } from "lucide-react";
import { supabase } from "../lib/supabase";

type WorkflowRecord = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  trigger_type: "event" | "manual";
  definition: {
    trigger: { event_type?: string };
    steps: Array<Record<string, unknown>>;
  };
  is_enabled: boolean;
  version: number;
  created_at: string;
  updated_at: string;
};

type Props = {
  organizationId: string;
  role: string;
};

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

export default function WorkflowManager({ organizationId, role }: Props) {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("lead.created");
  const [outputEvent, setOutputEvent] = useState("lead.review_requested");
  const [payloadText, setPayloadText] = useState("{}");
  const canManage = role === "owner" || role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await callWorkflowApi<{ workflows: WorkflowRecord[] }>(organizationId, "GET");
      setWorkflows(result.workflows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load workflows.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  async function createWorkflow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    let payload: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(payloadText);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("Payload must be a JSON object.");
      }
      payload = parsed as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payload JSON is invalid.");
      return;
    }
    setSaving(true);
    try {
      await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "POST", {
        name: name.trim(),
        description: description.trim() || null,
        trigger_type: "event",
        is_enabled: false,
        definition: {
          trigger: { event_type: triggerEvent.trim() },
          steps: [{
            id: "emit-result",
            type: "event.emit",
            event_type: outputEvent.trim(),
            payload,
          }],
        },
      });
      setName("");
      setDescription("");
      setPayloadText("{}");
      setShowForm(false);
      setNotice("Workflow saved as disabled. Review it before enabling.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create workflow.");
    } finally {
      setSaving(false);
    }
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
    <section className="panel mt-7 p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="eyebrow">Event automation</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Workflow definitions</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">When a matching business event arrives, Meridian queues the saved workflow definition for controlled execution.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} disabled={loading || saving} aria-label="Refresh workflows" className="rounded-lg border border-line p-2.5 text-muted hover:bg-canvas disabled:opacity-50"><RefreshCw size={15}/></button>
          {canManage && <button onClick={() => setShowForm(value => !value)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>New workflow<ChevronDown size={13}/></button>}
        </div>
      </div>

      {error && <div role="alert" className="mt-4 rounded-lg border border-[#D8A18D] bg-[#F8E9E1] px-3 py-2.5 text-xs text-[#843E2C]">{error}</div>}
      {notice && <div role="status" className="mt-4 rounded-lg border border-line bg-surface-soft px-3 py-2.5 text-xs text-ink">{notice}</div>}

      {showForm && canManage && <form onSubmit={createWorkflow} className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4 sm:grid-cols-2">
        <label className="text-[11px] font-medium">Workflow name
          <input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Review new leads" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium">Trigger event
          <input required pattern="[a-z0-9][a-z0-9._-]{1,119}" value={triggerEvent} onChange={event => setTriggerEvent(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium sm:col-span-2">Description
          <input maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What should this workflow accomplish?" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium">Emitted event
          <input required pattern="[a-z0-9][a-z0-9._-]{1,119}" value={outputEvent} onChange={event => setOutputEvent(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium">Event payload (JSON object)
          <textarea rows={3} value={payloadText} onChange={event => setPayloadText(event.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs"/>
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <button disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-50">{saving?<LoaderCircle className="animate-spin" size={14}/>:<Check size={14}/>}Save disabled workflow</button>
          <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button>
        </div>
      </form>}

      <div className="mt-5 divide-y divide-line">
        {loading ? <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted"><LoaderCircle className="animate-spin" size={15}/>Loading workflow definitions…</div>
        : workflows.length ? workflows.map(workflow => (
          <article key={workflow.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{workflow.name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] ${workflow.is_enabled ? "bg-[#E4EEE5] text-[#3D6848]" : "bg-surface-soft text-muted"}`}>{workflow.is_enabled ? "Enabled" : "Disabled"}</span></div>
              <p className="mt-1 text-xs text-muted">{workflow.description || "No description"}</p>
              <p className="mt-2 text-[10px] text-muted">On <code>{workflow.definition?.trigger?.event_type ?? workflow.trigger_type}</code> → {workflow.definition?.steps?.length ?? 0} step(s) · Version {workflow.version}</p>
            </div>
            {canManage && <button disabled={saving} onClick={() => void toggleWorkflow(workflow)} className="rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50">{workflow.is_enabled ? "Disable" : "Enable"}</button>}
          </article>
        )) : <div className="py-10 text-center"><Workflow size={22} className="mx-auto text-muted"/><p className="mt-3 text-xs font-medium">No workflows defined</p><p className="mt-1 text-[11px] text-muted">Create a workflow to react to business events.</p></div>}
      </div>
      {!canManage && <p className="mt-4 border-t border-line pt-3 text-[10px] text-muted">Your workspace role is read-only for workflow management. Ask an owner or admin to make changes.</p>}
    </section>
  );
}
