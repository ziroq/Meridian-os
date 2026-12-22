import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Activity, CheckCircle2, ListChecks, Workflow } from "lucide-react";

type Props = { client: SupabaseClient; workspaceId: string };

export default function AutomationSummary({ client, workspaceId }: Props) {
  const [counts, setCounts] = useState<{ active: number; runs7d: number; failed7d: number; pending: number; tasks: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    (async () => {
      const [defs, runs, failed, pending, tasks] = await Promise.all([
        client.from("workflow_definitions").select("id", { count: "exact", head: true }).eq("organization_id", workspaceId).eq("is_enabled", true),
        client.from("workflow_runs").select("id", { count: "exact", head: true }).eq("organization_id", workspaceId).gte("created_at", since),
        client.from("workflow_runs").select("id", { count: "exact", head: true }).eq("organization_id", workspaceId).eq("status", "failed").gte("created_at", since),
        client.from("approvals").select("id", { count: "exact", head: true }).eq("organization_id", workspaceId).eq("status", "pending"),
        client.from("tasks").select("id", { count: "exact", head: true }).eq("organization_id", workspaceId).eq("status", "open").not("created_by", "is", null)
      ]);
      if (cancelled) return;
      const failure = defs.error ?? runs.error ?? failed.error ?? pending.error ?? tasks.error;
      if (failure) { setError(failure.message); return; }
      setCounts({
        active: defs.count ?? 0,
        runs7d: runs.count ?? 0,
        failed7d: failed.count ?? 0,
        pending: pending.count ?? 0,
        tasks: tasks.count ?? 0
      });
    })();
    return () => { cancelled = true; };
  }, [client, workspaceId]);

  const items = counts ? [
    { label: "Active workflows", value: String(counts.active), note: "Switched on for this workspace", icon: Workflow },
    { label: "Runs in 7 days", value: String(counts.runs7d), note: counts.failed7d ? counts.failed7d + " failed" : "No failures", icon: Activity },
    { label: "Waiting for approval", value: String(counts.pending), note: "Needs an owner or admin decision", icon: CheckCircle2 },
    { label: "Open automated tasks", value: String(counts.tasks), note: "Tasks still open in this workspace", icon: ListChecks }
  ] : [];

  return (
    <section className="panel mt-4 p-5">
      <div className="flex items-center gap-2"><Workflow size={15} className="text-accent-strong"/><h2 className="font-display text-lg font-semibold">Automation</h2></div>
      {error && <p role="alert" className="mt-3 text-xs text-[#843E2C]">{error}</p>}
      {!counts && !error && <p className="mt-3 text-xs text-muted">Loading automation activity…</p>}
      {counts && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {items.map(item => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-lg bg-surface-soft p-4">
                <div className="flex items-start justify-between gap-2"><p className="text-xs text-muted">{item.label}</p><Icon size={15} className="text-accent-strong"/></div>
                <p className="mt-3 font-display text-2xl font-semibold">{item.value}</p>
                <p className="mt-1 text-[10px] text-muted">{item.note}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
