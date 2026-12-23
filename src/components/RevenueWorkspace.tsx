import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { ArrowRight, LoaderCircle, Target, TrendingUp, Trophy, XCircle } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

const stages = [
  { id: "qualification", label: "Qualification", probability: 10 },
  { id: "discovery", label: "Discovery", probability: 25 },
  { id: "proposal", label: "Proposal", probability: 50 },
  { id: "negotiation", label: "Negotiation", probability: 75 },
  { id: "won", label: "Won", probability: 100 },
  { id: "lost", label: "Lost", probability: 0 }
] as const;

type Deal = {
  id: string;
  title: string;
  stage: string;
  amount: number | null;
  currency: string;
  expected_close_at: string | null;
  lost_reason: string | null;
};

type SummaryRow = { stage: string; currency: string; deal_count: number; amount_total: number; weighted_total: number };
type Lead = { id: string; full_name: string; email: string | null; status: string };

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return currency + " " + Math.round(value).toLocaleString();
  }
}
function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}

export default function RevenueWorkspace({ client, workspace, session }: Props) {
  const canEdit = workspace.role !== "viewer";
  const [deals, setDeals] = useState<Deal[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lossReason, setLossReason] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dealRes, summaryRes, leadRes] = await Promise.all([
        client.from("opportunities").select("id,title,stage,amount,currency,expected_close_at,lost_reason").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(200),
        client.rpc("revenue_pipeline_summary", { p_organization_id: workspace.id }),
        client.from("leads").select("id,full_name,email,status").eq("organization_id", workspace.id).in("status", ["new", "contacted", "qualified"]).order("created_at", { ascending: false }).limit(20)
      ]);
      const failure = dealRes.error ?? summaryRes.error ?? leadRes.error;
      if (failure) setError(failure.message);
      setDeals((dealRes.data ?? []) as unknown as Deal[]);
      setSummary((summaryRes.data ?? []) as unknown as SummaryRow[]);
      setLeads((leadRes.data ?? []) as Lead[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  async function convertLead(lead: Lead) {
    if (!canEdit) return;
    setBusy(true); setError(""); setNotice("");
    const { error: rpcError } = await client.rpc("convert_lead_to_opportunity", {
      p_lead_id: lead.id, p_title: lead.full_name + " deal", p_amount: null, p_currency: workspace.default_currency, p_expected_close: null
    });
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else { setNotice(lead.full_name + " is now a deal in qualification. Add a value when you know it."); await load(); }
  }

  async function moveDeal(deal: Deal, stage: string) {
    if (!canEdit || stage === deal.stage) return;
    if (stage === "lost" && !(lossReason[deal.id] ?? "").trim()) {
      setError("Write why this deal was lost before moving it.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    const patch: Record<string, unknown> = { stage };
    if (stage === "lost") patch.lost_reason = (lossReason[deal.id] ?? "").trim();
    const { error: updateError } = await client.from("opportunities").update(patch).eq("id", deal.id);
    setBusy(false);
    if (updateError) setError(errorText(updateError));
    else { setNotice("Moved to " + stage + "."); await load(); }
  }

  async function setValue(deal: Deal, value: string) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) { setError("Enter a value of zero or more."); return; }
    setBusy(true); setError("");
    const { error: updateError } = await client.from("opportunities").update({ amount }).eq("id", deal.id);
    setBusy(false);
    if (updateError) setError(errorText(updateError));
    else await load();
  }

  const open = summary.filter(row => row.stage !== "won" && row.stage !== "lost");
  const openValue = open.reduce((sum, row) => sum + Number(row.amount_total), 0);
  const weightedOpen = open.reduce((sum, row) => sum + Number(row.weighted_total), 0);
  const wonValue = summary.filter(row => row.stage === "won").reduce((sum, row) => sum + Number(row.amount_total), 0);
  const currency = summary[0]?.currency ?? workspace.default_currency;

  return (
    <div className="mt-7 space-y-5">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <div className="grid gap-3 sm:grid-cols-3">
        <section className="panel p-4"><div className="flex items-start justify-between"><p className="text-xs text-muted">Open pipeline</p><Target size={16} className="text-accent-strong"/></div><p className="mt-4 font-display text-2xl font-semibold">{money(openValue, currency)}</p><p className="mt-1 text-[10px] text-muted">Full value of deals still open</p></section>
        <section className="panel p-4"><div className="flex items-start justify-between"><p className="text-xs text-muted">Weighted forecast</p><TrendingUp size={16} className="text-accent-strong"/></div><p className="mt-4 font-display text-2xl font-semibold">{money(weightedOpen, currency)}</p><p className="mt-1 text-[10px] text-muted">Each stage counted at its win chance: 10, 25, 50 or 75 percent</p></section>
        <section className="panel p-4"><div className="flex items-start justify-between"><p className="text-xs text-muted">Won</p><Trophy size={16} className="text-accent-strong"/></div><p className="mt-4 font-display text-2xl font-semibold">{money(wonValue, currency)}</p><p className="mt-1 text-[10px] text-muted">Compare with cash collected on the Cash screen</p></section>
      </div>

      <section className="panel p-5">
        <p className="eyebrow">Leads ready to convert</p>
        <h2 className="mt-1 font-display text-xl font-semibold">Turn a lead into a deal</h2>
        <div className="mt-4 divide-y divide-line">
          {leads.map(lead => (
            <div key={lead.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="truncate text-xs font-semibold">{lead.full_name}</p><p className="mt-1 text-[10px] text-muted">{lead.email ?? "No email"} · {lead.status}</p></div>
              <button disabled={!canEdit || busy} onClick={() => convertLead(lead)} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-40"><ArrowRight size={13}/>Create deal</button>
            </div>
          ))}
          {!leads.length && <p className="py-6 text-center text-xs text-muted">{loading ? "Loading leads…" : "No open leads. Capture leads on the Demand screen."}</p>}
        </div>
      </section>

      <div className="grid gap-4 overflow-x-auto xl:grid-cols-6">
        {stages.map(stage => {
          const stageDeals = deals.filter(deal => deal.stage === stage.id);
          const row = summary.find(item => item.stage === stage.id);
          return (
            <section key={stage.id} className="panel min-w-[220px] p-4">
              <div className="flex items-center justify-between"><p className="text-xs font-semibold">{stage.label}</p><span className="text-[10px] text-muted">{stage.probability}%</span></div>
              <p className="mt-2 font-display text-lg font-semibold">{money(Number(row?.amount_total ?? 0), currency)}</p>
              <p className="text-[10px] text-muted">{stageDeals.length} deal{stageDeals.length === 1 ? "" : "s"}</p>
              <div className="mt-3 space-y-2">
                {stageDeals.map(deal => (
                  <div key={deal.id} className="rounded-lg border border-line bg-canvas p-3">
                    <p className="truncate text-xs font-semibold">{deal.title}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <input type="number" min="0" step="100" defaultValue={deal.amount ?? ""} disabled={!canEdit || deal.stage === "won" || deal.stage === "lost"} onBlur={e => { if (e.target.value !== String(deal.amount ?? "")) void setValue(deal, e.target.value); }} placeholder="Value" className="min-h-8 w-full rounded-md border border-line bg-canvas px-2 text-[11px] disabled:opacity-60"/>
                    </div>
                    {deal.stage !== "won" && deal.stage !== "lost" && canEdit && (
                      <div className="mt-2 space-y-2">
                        <select value="" onChange={e => { if (e.target.value) void moveDeal(deal, e.target.value); }} className="min-h-8 w-full rounded-md border border-line bg-canvas px-2 text-[11px]">
                          <option value="">Move to…</option>
                          {stages.filter(s => s.id !== deal.stage).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                        <input value={lossReason[deal.id] ?? ""} onChange={e => setLossReason(prev => ({ ...prev, [deal.id]: e.target.value }))} placeholder="Reason if lost" className="min-h-8 w-full rounded-md border border-line bg-canvas px-2 text-[11px]"/>
                      </div>
                    )}
                    {deal.stage === "lost" && deal.lost_reason && <p className="mt-2 flex items-start gap-1 text-[10px] text-muted"><XCircle size={11} className="mt-0.5 shrink-0"/>{deal.lost_reason}</p>}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {busy && <div className="flex items-center gap-2 text-[11px] text-muted"><LoaderCircle className="animate-spin" size={13}/>Saving…</div>}
      <p className="text-[10px] text-muted">Signed in as {session.user.email}. Every stage change is recorded in the deal's history.</p>
    </div>
  );
}
