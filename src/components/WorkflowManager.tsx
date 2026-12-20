import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Check, ChevronDown, Copy, LoaderCircle, Pencil, Plus, RefreshCw, Workflow } from "lucide-react";
import { supabase } from "../lib/supabase";

type WorkflowRecord = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  trigger_type: "event" | "manual";
  definition: {
    trigger: Record<string, unknown>;
    steps: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  is_enabled: boolean;
  version: number;
  created_at: string;
  updated_at: string;
};

type Props = { organizationId: string; role: string };
type FormMode = "create" | "edit" | "duplicate";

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

const starterDefinition = {
  trigger: { event_type: "lead.created" },
  steps: [{
    id: "emit-result",
    type: "event.emit",
    event_type: "lead.review_requested",
    payload: {},
  }],
};

export default function WorkflowManager({ organizationId, role }: Props) {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [definitionText, setDefinitionText] = useState(JSON.stringify(starterDefinition, null, 2));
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

  function openForm(mode: FormMode, workflow?: WorkflowRecord) {
    setError("");
    setNotice("");
    setFormMode(mode);
    setEditingWorkflow(mode === "create" ? null : workflow ?? null);
    setName(mode === "create" ? "" : `${workflow?.name ?? "Workflow"}${mode === "duplicate" ? " copy" : ""}`);
    setDescription(workflow?.description ?? "");
    setDefinitionText(JSON.stringify(workflow?.definition ?? starterDefinition, null, 2));
    setShowForm(true);
  }

  async function saveWorkflow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    let definition: WorkflowRecord["definition"];
    try {
      const parsed: unknown = JSON.parse(definitionText);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("Workflow definition must be a JSON object.");
      }
      const candidate = parsed as Record<string, unknown>;
      if (typeof candidate.trigger !== "object" || candidate.trigger === null || Array.isArray(candidate.trigger)) {
        throw new Error("Definition must contain a trigger object.");
      }
      if (!Array.isArray(candidate.steps)) {
        throw new Error("Definition must contain a steps array.");
      }
      definition = candidate as WorkflowRecord["definition"];
    } catch (err) {
      setError(err instanceof Error ? err.message : "Workflow definition JSON is invalid.");
      return;
    }

    setSaving(true);
    try {
      if (formMode === "edit" && editingWorkflow) {
        await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "PATCH", {
          id: editingWorkflow.id,
          expected_version: editingWorkflow.version,
          name: name.trim(),
          description: description.trim() || null,
          trigger_type: editingWorkflow.trigger_type,
          definition,
          is_enabled: false,
        });
        setNotice("Workflow updated, version incremented and left disabled for review.");
      } else {
        await callWorkflowApi<{ workflow: WorkflowRecord }>(organizationId, "POST", {
          name: name.trim(),
          description: description.trim() || null,
          trigger_type: editingWorkflow?.trigger_type ?? "event",
          is_enabled: false,
          definition,
        });
        setNotice(formMode === "duplicate"
          ? "Workflow duplicated as a new disabled definition."
          : "Workflow created as disabled. Review it before enabling.");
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
          {canManage && <button onClick={() => openForm("create")} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>New workflow<ChevronDown size={13}/></button>}
        </div>
      </div>

      {error && <div role="alert" className="mt-4 rounded-lg border border-[#D8A18D] bg-[#F8E9E1] px-3 py-2.5 text-xs text-[#843E2C]">{error}</div>}
      {notice && <div role="status" className="mt-4 rounded-lg border border-line bg-surface-soft px-3 py-2.5 text-xs text-ink">{notice}</div>}

      {showForm && canManage && <form onSubmit={saveWorkflow} className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4">
        <div>
          <p className="text-xs font-semibold">{formMode === "edit" ? "Edit workflow" : formMode === "duplicate" ? "Duplicate workflow" : "Create workflow"}</p>
          <p className="mt-1 text-[10px] leading-5 text-muted">Definitions are validated by the server. Saved workflows remain disabled until an owner or admin enables them.</p>
        </div>
        <label className="text-[11px] font-medium">Workflow name
          <input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Review new leads" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium">Description
          <input maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What should this workflow accomplish?" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
        </label>
        <label className="text-[11px] font-medium">Workflow definition (JSON)
          <textarea required rows={12} spellCheck={false} value={definitionText} onChange={event => setDefinitionText(event.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-[11px] leading-5"/>
        </label>
        <div className="flex flex-wrap gap-2">
          <button disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-50">{saving?<LoaderCircle className="animate-spin" size={14}/>:<Check size={14}/>}Save disabled workflow</button>
          <button type="button" onClick={() => { setShowForm(false); setEditingWorkflow(null); }} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button>
        </div>
      </form>}

      <div className="mt-5 divide-y divide-line">
        {loading ? <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted"><LoaderCircle className="animate-spin" size={15}/>Loading workflow definitions…</div>
        : workflows.length ? workflows.map(workflow => (
          <article key={workflow.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{workflow.name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] ${workflow.is_enabled ? "bg-[#E4EEE5] text-[#3D6848]" : "bg-surface-soft text-muted"}`}>{workflow.is_enabled ? "Enabled" : "Disabled"}</span></div>
              <p className="mt-1 text-xs text-muted">{workflow.description || "No description"}</p>
              <p className="mt-2 text-[10px] text-muted">On <code>{String(workflow.definition?.trigger?.event_type ?? workflow.trigger_type)}</code> → {workflow.definition?.steps?.length ?? 0} step(s) · Version {workflow.version}</p>
            </div>
            {canManage && <div className="flex flex-wrap gap-2">
              <button disabled={saving} onClick={() => openForm("edit", workflow)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50"><Pencil size={12}/>Edit</button>
              <button disabled={saving} onClick={() => openForm("duplicate", workflow)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50"><Copy size={12}/>Duplicate</button>
              <button disabled={saving} onClick={() => void toggleWorkflow(workflow)} className="rounded-lg border border-line px-3 py-2 text-[11px] font-semibold hover:bg-canvas disabled:opacity-50">{workflow.is_enabled ? "Disable" : "Enable"}</button>
            </div>}
          </article>
        )) : <div className="py-10 text-center"><Workflow size={22} className="mx-auto text-muted"/><p className="mt-3 text-xs font-medium">No workflows defined</p><p className="mt-1 text-[11px] text-muted">Create a workflow to react to business events.</p></div>}
      </div>
      {!canManage && <p className="mt-4 border-t border-line pt-3 text-[10px] text-muted">Your workspace role is read-only for workflow management. Ask an owner or admin to make changes.</p>}
    </section>
  );
}
