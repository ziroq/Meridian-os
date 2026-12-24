import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, ArrowRight, CheckCircle2, Command, LoaderCircle, Search } from "lucide-react";
import OverviewDepth from "./OverviewDepth";

type Workspace = { id: string; name: string; role: string; default_currency: string };
type Props = {
  client: SupabaseClient;
  workspace: Workspace;
  session: Session;
  onNavigate: (page: string) => void;
};

type Counts = {
  leadsToContact: number;
  openDeals: number;
  openDealValue: number;
  openTasks: number;
  outstanding: number;
  outstandingByCurrency: Array<{ currency: string; amount: number }>;
  pendingApprovals: number;
  failedRuns: number;
  overdueInvoices: number;
};

type LeadRow = { id: string; full_name: string; email: string | null; source: string | null; status: string; created_at: string };
type InvoiceRow = { id: string; invoice_number: string; status: string; currency: string; total_amount: number; amount_paid: number; due_date: string | null; customers: { name: string } | null };

const commands: Array<{ words: string[]; page: string; answer: string }> = [
  { words: ["lead", "leads", "prospect", "demand"], page: "Demand", answer: "Opening Demand. Leads and follow-up live there." },
  { words: ["deal", "deals", "pipeline", "revenue", "opportunity", "forecast"], page: "Revenue & customers", answer: "Opening Revenue. Deals, stages and the weighted forecast live there." },
  { words: ["workflow", "workflows", "automation", "automate", "approval", "approvals", "webhook", "trigger"], page: "Workflows", answer: "Opening Workflows. Automations, approvals and run history live there." },
  { words: ["invoice", "invoices", "cash", "payment", "payments", "paid", "overdue", "owed", "collect"], page: "Cash", answer: "Opening Cash. Invoices, payments and balances live there." },
  { words: ["report", "reports", "website", "connect", "enquiry", "enquiries", "form"], page: "Reports", answer: "Opening Reports. Website connections and the weekly report live there." }
];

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
function ago(value: string) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 60) return minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 48) return hours + " h ago";
  return Math.round(hours / 24) + " days ago";
}

export default function OverviewWorkspace({ client, workspace, session, onNavigate }: Props) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const org = workspace.id;
      const [leadCount, leadList, deals, tasks, invoiceList, cash, approvals, runs, overdue] = await Promise.all([
        client.from("leads").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "new"),
        client.from("leads").select("id,full_name,email,source,status,created_at").eq("organization_id", org).in("status", ["new", "contacted", "qualified"]).order("created_at", { ascending: false }).limit(6),
        client.rpc("revenue_pipeline_summary", { p_organization_id: org }),
        client.from("tasks").select("id", { count: "exact", head: true }).eq("organization_id", org).in("status", ["open", "in_progress", "blocked"]),
        client.from("invoices").select("id,invoice_number,status,currency,total_amount,amount_paid,due_date,customers(name)").eq("organization_id", org).in("status", ["issued", "partially_paid", "overdue"]).order("due_date", { ascending: true, nullsFirst: false }).limit(6),
        client.rpc("workspace_cash_summary", { p_organization_id: org }),
        client.from("approvals").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "pending"),
        client.from("workflow_runs").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "failed").gte("created_at", new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()),
        client.from("invoices").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "overdue")
      ]);
      const failure = leadCount.error ?? leadList.error ?? deals.error ?? tasks.error ?? invoiceList.error ?? cash.error ?? approvals.error ?? runs.error ?? overdue.error;
      if (failure) setError(failure.message);

      const dealRows = (deals.data ?? []) as Array<{ stage: string; currency: string; deal_count: number; amount_total: number }>;
      const openDealRows = dealRows.filter(row => row.stage !== "won" && row.stage !== "lost");
      const cashRows = (cash.data ?? []) as Array<{ currency: string; outstanding_amount: number; open_invoice_count: number }>;

      setCounts({
        leadsToContact: leadCount.count ?? 0,
        openDeals: openDealRows.reduce((sum, row) => sum + Number(row.deal_count), 0),
        openDealValue: openDealRows.reduce((sum, row) => sum + Number(row.amount_total), 0),
        openTasks: tasks.count ?? 0,
        outstanding: cashRows.reduce((sum, row) => sum + Number(row.outstanding_amount), 0),
        outstandingByCurrency: cashRows.map(row => ({ currency: row.currency, amount: Number(row.outstanding_amount) })),
        pendingApprovals: approvals.count ?? 0,
        failedRuns: runs.count ?? 0,
        overdueInvoices: overdue.count ?? 0
      });
      setLeads((leadList.data ?? []) as LeadRow[]);
      setInvoices((invoiceList.data ?? []) as unknown as InvoiceRow[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  function runCommand(event: FormEvent) {
    event.preventDefault();
    const text = query.trim().toLowerCase();
    if (!text) return;
    const words = text.split(/\s+/);
    const match = commands.find(item => item.words.some(word => words.includes(word)));
    if (match) {
      setAnswer(match.answer);
      onNavigate(match.page);
    } else {
      setAnswer("Try: \u201Coverdue invoices\u201D, \u201Cnew leads\u201D, \u201Copen deals\u201D or \u201Cpending approvals\u201D.");
    }
    setQuery("");
  }

  const attention = counts ? [
    counts.pendingApprovals > 0 && { key: "approvals", title: counts.pendingApprovals + " approval" + (counts.pendingApprovals === 1 ? "" : "s") + " waiting", detail: "A workflow is paused until someone decides.", page: "Workflows" },
    counts.overdueInvoices > 0 && { key: "overdue", title: counts.overdueInvoices + " overdue invoice" + (counts.overdueInvoices === 1 ? "" : "s"), detail: "Past due. Chase payment or record a payment.", page: "Cash" },
    counts.leadsToContact > 0 && { key: "leads", title: counts.leadsToContact + " new lead" + (counts.leadsToContact === 1 ? "" : "s") + " to contact", detail: "Capture is done. Follow-up is next.", page: "Demand" },
    counts.failedRuns > 0 && { key: "runs", title: counts.failedRuns + " failed run" + (counts.failedRuns === 1 ? "" : "s") + " this week", detail: "Open Workflows to see the step that failed.", page: "Workflows" }
  ].filter(Boolean) as Array<{ key: string; title: string; detail: string; page: string }> : [];

  const flow = counts ? [
    { label: "Demand", value: String(counts.leadsToContact), note: "new leads", page: "Demand" },
    { label: "Revenue", value: money(counts.openDealValue, workspace.default_currency), note: counts.openDeals + " open deals", page: "Revenue & customers" },
    { label: "Delivery", value: String(counts.openTasks), note: "open tasks", page: "Operations" },
    { label: "Cash", value: counts.outstandingByCurrency.length ? counts.outstandingByCurrency.map(row => money(row.amount, row.currency)).join(" · ") : money(0, workspace.default_currency), note: "outstanding", page: "Cash" }
  ] : [];

  const firstName = (session.user.email ?? "").split("@")[0] || "there";

  return (
    <div className="mt-7 space-y-6">
      <section className="panel p-6 sm:p-8">
        <p className="eyebrow">{workspace.name}</p>
        <h2 className="mt-2 font-display text-3xl font-semibold tracking-[-.03em] sm:text-4xl">What needs running today, {firstName}?</h2>
        <form onSubmit={runCommand} className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 shadow-panel focus-within:border-accent">
          <Search size={18} className="shrink-0 text-muted"/>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Tell Meridian what to do"
            placeholder="Tell Meridian what to do: overdue invoices, new leads, open deals…"
            className="min-h-11 w-full bg-transparent text-base outline-none"
          />
          <button className="hidden shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong sm:inline-flex"><Command size={13}/>Go</button>
        </form>
        {answer && <p role="status" className="mt-3 text-xs text-muted">{answer}</p>}
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-danger-bg px-4 py-3 text-xs text-danger-ink">{error}</div>}

      <section>
        <div className="grid gap-3 md:grid-cols-4">
          {flow.map((step, index) => (
            <button key={step.label} onClick={() => onNavigate(step.page)} className="panel group flex flex-col items-start p-5 text-left hover:border-accent">
              <div className="flex w-full items-center justify-between"><p className="eyebrow">{index + 1}. {step.label}</p><ArrowRight size={14} className="text-muted transition-transform group-hover:translate-x-0.5"/></div>
              <p className="mt-4 font-display text-2xl font-semibold">{step.value}</p>
              <p className="mt-1 text-xs text-muted">{step.note}</p>
            </button>
          ))}
          {!counts && <div className="col-span-full flex items-center gap-2 text-xs text-muted"><LoaderCircle size={14} className="animate-spin"/>Reading your records…</div>}
        </div>
      </section>

      <section className="panel p-5">
        <div className="flex items-center justify-between">
          <div><p className="eyebrow">Needs you today</p><h3 className="mt-1 font-display text-xl font-semibold">{attention.length ? attention.length + " thing" + (attention.length === 1 ? "" : "s") + " to act on" : "All clear"}</h3></div>
          {loading && <LoaderCircle size={14} className="animate-spin text-muted"/>}
        </div>
        {attention.length ? (
          <div className="mt-4 divide-y divide-line">
            {attention.map(item => (
              <button key={item.key} onClick={() => onNavigate(item.page)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
                <div className="flex min-w-0 items-start gap-3"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-accent-strong"/><div className="min-w-0"><p className="text-sm font-semibold">{item.title}</p><p className="mt-0.5 text-xs text-muted">{item.detail}</p></div></div>
                <ArrowRight size={14} className="shrink-0 text-muted"/>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted"><CheckCircle2 size={16} className="text-accent-strong"/>Nothing is waiting on you. Capture leads or record invoices and this list fills in.</p>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel p-5">
          <div className="flex items-end justify-between gap-3">
            <div><p className="eyebrow">Leads</p><h3 className="mt-1 font-display text-xl font-semibold">{counts ? counts.leadsToContact + " new · " + leads.length + " showing" : "Loading"}</h3></div>
            <button onClick={() => onNavigate("Demand")} className="text-xs font-semibold text-accent-strong">Open Demand</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">Name</th><th className="py-2 pr-3 font-semibold">Source</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 font-semibold">Added</th></tr></thead>
              <tbody className="divide-y divide-line">
                {leads.map(lead => (
                  <tr key={lead.id}>
                    <td className="py-3 pr-3"><p className="text-xs font-semibold">{lead.full_name}</p><p className="text-[10px] text-muted">{lead.email ?? "No email"}</p></td>
                    <td className="py-3 pr-3 text-xs capitalize">{(lead.source ?? "unknown").replaceAll("_", " ")}</td>
                    <td className="py-3 pr-3 text-xs capitalize text-muted">{lead.status}</td>
                    <td className="py-3 text-xs text-muted">{ago(lead.created_at)}</td>
                  </tr>
                ))}
                {!leads.length && !loading && <tr><td colSpan={4} className="py-8 text-center text-xs text-muted">No open leads. Capture one on the Demand screen.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel p-5">
          <div className="flex items-end justify-between gap-3">
            <div><p className="eyebrow">Cash</p><h3 className="mt-1 font-display text-xl font-semibold">{counts ? counts.overdueInvoices + " overdue · " + invoices.length + " open" : "Loading"}</h3></div>
            <button onClick={() => onNavigate("Cash")} className="text-xs font-semibold text-accent-strong">Open Cash</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">Invoice</th><th className="py-2 pr-3 font-semibold">Due</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 text-right font-semibold">Balance</th></tr></thead>
              <tbody className="divide-y divide-line">
                {invoices.map(invoice => (
                  <tr key={invoice.id}>
                    <td className="py-3 pr-3"><p className="text-xs font-semibold">{invoice.invoice_number}</p><p className="text-[10px] text-muted">{invoice.customers?.name ?? "Customer"}</p></td>
                    <td className="py-3 pr-3 text-xs text-muted">{invoice.due_date ?? "No date"}</td>
                    <td className="py-3 pr-3 text-xs capitalize text-muted">{invoice.status.replace("_", " ")}</td>
                    <td className="py-3 text-right text-xs font-semibold">{money(Number(invoice.total_amount) - Number(invoice.amount_paid), invoice.currency)}</td>
                  </tr>
                ))}
                {!invoices.length && !loading && <tr><td colSpan={4} className="py-8 text-center text-xs text-muted">No open invoices. Record one from the Cash screen.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <OverviewDepth client={client} workspace={workspace} onNavigate={onNavigate} />
    </div>
  );
}
