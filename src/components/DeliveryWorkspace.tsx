import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { CheckCircle2, LoaderCircle, Plus } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

type ProjectRow = {
  project_id: string; project_name: string; status: string; customer_name: string | null;
  deal_amount: number | null; currency: string | null; open_milestones: number;
  overdue_milestones: number; next_milestone: string | null; next_due_at: string | null;
};
type Milestone = { id: string; name: string; status: string; due_at: string | null };

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}
function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value); }
  catch { return currency + " " + Math.round(value).toLocaleString(); }
}
function when(value: string | null) {
  if (!value) return "No date";
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function DeliveryWorkspace({ client, workspace }: Props) {
  const canEdit = workspace.role !== "viewer";
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [milestoneName, setMilestoneName] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    const { data, error: rpcError } = await client.rpc("project_overview", { p_organization_id: workspace.id });
    setLoading(false);
    if (rpcError) { setError(errorText(rpcError)); return; }
    setProjects((data ?? []) as ProjectRow[]);
  }, [client, workspace.id]);

  const loadMilestones = useCallback(async (projectId: string) => {
    const { data, error: queryError } = await client.from("project_milestones")
      .select("id,name,status,due_at").eq("project_id", projectId).order("due_at", { ascending: true, nullsFirst: false });
    if (queryError) { setError(queryError.message); return; }
    setMilestones((data ?? []) as Milestone[]);
  }, [client]);

  useEffect(() => { void loadProjects(); }, [loadProjects]);
  useEffect(() => { if (selected) void loadMilestones(selected); else setMilestones([]); }, [selected, loadMilestones]);

  async function addMilestone() {
    if (!canEdit || !selected || milestoneName.trim().length < 2) return;
    setBusy(true); setError(""); setNotice("");
    const project = projects.find(item => item.project_id === selected);
    const { data: auth } = await client.auth.getUser();
    const { error: insertError } = await client.from("project_milestones").insert({
      organization_id: workspace.id,
      project_id: selected,
      name: milestoneName.trim(),
      status: "pending",
      due_at: milestoneDue ? new Date(milestoneDue + "T17:00:00").toISOString() : null
    });
    setBusy(false);
    if (insertError) { setError(insertError.message); return; }
    void project; void auth;
    setMilestoneName(""); setMilestoneDue("");
    setNotice("Milestone added.");
    await loadMilestones(selected);
    await loadProjects();
  }

  async function toggleMilestone(item: Milestone) {
    if (!canEdit) return;
    const next = item.status === "completed" ? "pending" : "completed";
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await client.from("project_milestones")
      .update({ status: next, completed_at: next === "completed" ? new Date().toISOString() : null })
      .eq("id", item.id);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    if (selected) await loadMilestones(selected);
    await loadProjects();
  }

  async function completeProject(projectId: string) {
    if (!canEdit) return;
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await client.from("projects").update({ status: "completed" }).eq("id", projectId);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    setNotice("Project marked delivered.");
    await loadProjects();
  }

  const current = projects.find(item => item.project_id === selected) ?? null;

  return (
    <div className="mt-7 space-y-6">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-danger-bg px-4 py-3 text-xs text-danger-ink">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <section className="panel p-5">
        <div className="flex items-end justify-between gap-3">
          <div><p className="eyebrow">Delivery</p><h2 className="mt-1 font-display text-xl font-semibold">{projects.length} project{projects.length === 1 ? "" : "s"}</h2><p className="mt-1 text-xs text-muted">A project is created automatically when a deal is won.</p></div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">Project</th><th className="py-2 pr-3 font-semibold">Client</th><th className="py-2 pr-3 font-semibold">Value</th><th className="py-2 pr-3 font-semibold">Open</th><th className="py-2 pr-3 font-semibold">Overdue</th><th className="py-2 font-semibold">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {projects.map(item => (
                <tr key={item.project_id} onClick={() => setSelected(item.project_id)} className={"cursor-pointer " + (selected === item.project_id ? "bg-surface-soft" : "")}>
                  <td className="py-3 pr-3 text-xs font-semibold">{item.project_name}</td>
                  <td className="py-3 pr-3 text-xs text-muted">{item.customer_name ?? "No client"}</td>
                  <td className="py-3 pr-3 text-xs">{item.deal_amount != null ? money(Number(item.deal_amount), item.currency ?? workspace.default_currency) : "No value"}</td>
                  <td className="py-3 pr-3 text-xs">{item.open_milestones}</td>
                  <td className="py-3 pr-3 text-xs">{item.overdue_milestones > 0 ? <span className="font-semibold text-accent-strong">{item.overdue_milestones}</span> : "0"}</td>
                  <td className="py-3 text-xs capitalize text-muted">{item.status}</td>
                </tr>
              ))}
              {!projects.length && !loading && <tr><td colSpan={6} className="py-8 text-center text-xs text-muted">No projects yet. Win a deal on the Revenue screen and its project appears here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {current && (
        <section className="panel p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div><p className="eyebrow">Selected project</p><h3 className="mt-1 font-display text-xl font-semibold">{current.project_name}</h3><p className="mt-1 text-xs text-muted">{current.customer_name ?? "No client"} · next due: {current.next_milestone ? current.next_milestone + " · " + when(current.next_due_at) : "no open milestones"}</p></div>
            {canEdit && current.status !== "completed" && (
              <button onClick={() => completeProject(current.project_id)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-60"><CheckCircle2 size={13}/>Mark delivered</button>
            )}
          </div>

          <div className="mt-5 divide-y divide-line">
            {milestones.map(item => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <input type="checkbox" checked={item.status === "completed"} disabled={!canEdit || busy} onChange={() => toggleMilestone(item)} aria-label={"Mark " + item.name + " complete"} />
                  <div className="min-w-0"><p className={"truncate text-xs font-semibold " + (item.status === "completed" ? "line-through text-muted" : "")}>{item.name}</p><p className="text-[11px] text-muted">Due {when(item.due_at)}</p></div>
                </div>
                <span className="shrink-0 text-[11px] capitalize text-muted">{item.status === "completed" ? "Done" : (item.due_at && new Date(item.due_at) < new Date() ? "Overdue" : item.status)}</span>
              </div>
            ))}
            {!milestones.length && <p className="py-6 text-center text-xs text-muted">No milestones yet. Add the first one below.</p>}
          </div>

          {canEdit && current.status !== "completed" && (
            <div className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4 sm:grid-cols-[1fr_auto_auto]">
              <input value={milestoneName} maxLength={160} onChange={e => setMilestoneName(e.target.value)} placeholder="Milestone, e.g. Logo concepts" className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
              <input type="date" value={milestoneDue} onChange={e => setMilestoneDue(e.target.value)} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
              <button onClick={addMilestone} disabled={busy || milestoneName.trim().length < 2} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{busy ? <LoaderCircle size={13} className="animate-spin"/> : <Plus size={13}/>}Add milestone</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
