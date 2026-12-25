import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Activity, CalendarClock, GitBranch, Layers } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; default_currency: string };
  onNavigate: (page: string) => void;
};

type StageRow = { stage: string; currency: string; deal_count: number; amount_total: number; weighted_total: number };
type FollowUp = { id: string; full_name: string; source: string | null; next_follow_up_at: string; status: string };
type Run = { id: string; status: string; created_at: string; last_error: string | null };
type Event = { id: string; action: string; entity_type: string | null; created_at: string };

const stageOrder = ["qualification", "discovery", "proposal", "negotiation", "won", "lost"];
const stageLabels: Record<string, string> = {
  qualification: "Qualification", discovery: "Discovery", proposal: "Proposal",
  negotiation: "Negotiation", won: "Won", lost: "Lost"
};
const runLabels: Record<string, string> = {
  queued: "Queued", running: "Running", waiting_approval: "Waiting for approval",
  succeeded: "Completed", failed: "Failed", cancelled: "Cancelled"
};

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value); }
  catch { return currency + " " + Math.round(value).toLocaleString(); }
}
function when(value: string) {
  return new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function OverviewDepth({ client, workspace, onNavigate }: Props) {
  const [stages, setStages] = useState<StageRow[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const org = workspace.id;
    const [pipeline, followRes, runRes, eventRes] = await Promise.all([
      client.rpc("revenue_pipeline_summary", { p_organization_id: org }),
      client.from("leads").select("id,full_name,source,next_follow_up_at,status").eq("organization_id", org)
        .not("next_follow_up_at", "is", null).in("status", ["new", "contacted", "qualified"])
        .order("next_follow_up_at", { ascending: true }).limit(8),
      client.from("workflow_runs").select("id,status,created_at,last_error").eq("organization_id", org)
        .order("created_at", { ascending: false }).limit(8),
      client.from("audit_logs").select("id,action,entity_type,created_at").eq("organization_id", org)
        .order("created_at", { ascending: false }).limit(10)
    ]);
    setStages((pipeline.data ?? []) as StageRow[]);
    setFollowUps((followRes.data ?? []) as FollowUp[]);
    setRuns((runRes.data ?? []) as Run[]);
    setEvents((eventRes.data ?? []) as Event[]);
    setLoading(false);
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  const byStage = stageOrder.map(stage => {
    const rows = stages.filter(row => row.stage === stage);
    return {
      stage,
      count: rows.reduce((sum, row) => sum + Number(row.deal_count), 0),
      value: rows.reduce((sum, row) => sum + Number(row.amount_total), 0),
      currency: rows[0]?.currency ?? workspace.default_currency
    };
  });
  const maxValue = Math.max(1, ...byStage.map(item => item.value));
  const now = Date.now();

  return (
    <div className="mt-6 space-y-6">
      <section className="panel p-5">
        <div className="flex items-center justify-between gap-3">
          <div><p className="eyebrow">Pipeline</p><h3 className="mt-1 font-display text-xl font-semibold">Where your deals sit</h3></div>
          <button onClick={() => onNavigate("Revenue & customers")} className="text-xs font-semibold text-accent-strong">Open Revenue</button>
        </div>
        <div className="mt-5 space-y-3">
          {byStage.map(item => (
            <div key={item.stage} className="grid grid-cols-[120px_1fr_auto] items-center gap-3">
              <p className="text-xs text-muted">{stageLabels[item.stage]}</p>
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-soft">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((item.value / maxValue) * 100)}%` }} />
              </div>
              <p className="min-w-[120px] text-right text-xs font-semibold">{item.count} · {money(item.value, item.currency)}</p>
            </div>
          ))}
          {!loading && byStage.every(item => item.count === 0) && (
            <p className="pt-2 text-xs text-muted">No deals yet. Turn a qualified lead into a deal on the Revenue screen.</p>
          )}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel p-5">
          <div className="flex items-center gap-2"><CalendarClock size={15} className="text-accent-strong"/><p className="eyebrow">Follow-ups</p></div>
          <h3 className="mt-1 font-display text-xl font-semibold">Scheduled next</h3>
          <div className="mt-4 divide-y divide-line">
            {followUps.map(item => {
              const overdue = new Date(item.next_follow_up_at).getTime() < now;
              return (
                <button key={item.id} onClick={() => onNavigate("Demand")} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{item.full_name}</p>
                    <p className="mt-1 text-[11px] text-muted capitalize">{(item.source ?? "unknown").replaceAll("_", " ")} · {item.status}</p>
                  </div>
                  <span className={"shrink-0 text-[11px] " + (overdue ? "font-semibold text-accent-strong" : "text-muted")}>{overdue ? "Overdue · " : ""}{when(item.next_follow_up_at)}</span>
                </button>
              );
            })}
            {!followUps.length && !loading && <p className="py-6 text-center text-xs text-muted">No follow-ups scheduled. Set one from a lead on the Demand screen.</p>}
          </div>
        </section>

        <section className="panel p-5">
          <div className="flex items-center gap-2"><GitBranch size={15} className="text-accent-strong"/><p className="eyebrow">Automation</p></div>
          <h3 className="mt-1 font-display text-xl font-semibold">Recent runs</h3>
          <div className="mt-4 divide-y divide-line">
            {runs.map(run => (
              <button key={run.id} onClick={() => onNavigate("Workflows")} className="flex w-full items-start justify-between gap-3 py-3 text-left">
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{runLabels[run.status] ?? run.status}</p>
                  {run.last_error && <p className="mt-1 truncate text-[11px] text-accent-strong">{run.last_error}</p>}
                </div>
                <span className="shrink-0 text-[11px] text-muted">{when(run.created_at)}</span>
              </button>
            ))}
            {!runs.length && !loading && <p className="py-6 text-center text-xs text-muted">No runs yet. A run appears when a business event matches an active workflow.</p>}
          </div>
        </section>
      </div>

      <section className="panel p-5">
        <div className="flex items-center gap-2"><Layers size={15} className="text-accent-strong"/><p className="eyebrow">Record trail</p></div>
        <h3 className="mt-1 font-display text-xl font-semibold">Latest changes in this workspace</h3>
        <div className="mt-4 divide-y divide-line">
          {events.map(item => (
            <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-2"><Activity size={13} className="text-muted"/><span className="text-xs capitalize">{item.action} · {(item.entity_type ?? "record").replaceAll("_", " ")}</span></div>
              <span className="shrink-0 text-[11px] text-muted">{when(item.created_at)}</span>
            </div>
          ))}
          {!events.length && !loading && <p className="py-6 text-center text-xs text-muted">Changes to customers, leads, deals, invoices and workflows are recorded here.</p>}
        </div>
      </section>
    </div>
  );
}
