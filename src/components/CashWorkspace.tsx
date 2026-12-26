import { useCallback, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { CheckCircle2, LoaderCircle, Wallet } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

type Invoice = {
  id: string; invoice_number: string; status: string; currency: string;
  total_amount: number; amount_paid: number; due_date: string | null;
  customer_id: string; customers: { name: string } | null;
};
type Customer = { id: string; name: string };
type Summary = { currency: string; open_invoice_count: number; overdue_invoice_count: number; outstanding_amount: number };
type History = { payment_date: string; amount: number; currency: string; method: string | null; reference: string | null; invoice_number: string };

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}
function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
  catch { return currency + " " + value.toFixed(2); }
}

export default function CashWorkspace({ client, workspace }: Props) {
  const canEdit = workspace.role !== "viewer";
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [summary, setSummary] = useState<Summary[]>([]);
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("bank transfer");
  const [reference, setReference] = useState("");
  const [historyCustomer, setHistoryCustomer] = useState("");
  const [history, setHistory] = useState<History[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [inv, cust, sum] = await Promise.all([
      client.from("invoices").select("id,invoice_number,status,currency,total_amount,amount_paid,due_date,customer_id,customers(name)")
        .eq("organization_id", workspace.id).in("status", ["issued", "partially_paid", "overdue"])
        .order("due_date", { ascending: true, nullsFirst: false }).limit(100),
      client.from("customers").select("id,name").eq("organization_id", workspace.id).order("name", { ascending: true }).limit(200),
      client.rpc("workspace_cash_summary", { p_organization_id: workspace.id })
    ]);
    const failure = inv.error ?? cust.error ?? sum.error;
    if (failure) { setError(failure.message); return; }
    setInvoices((inv.data ?? []) as unknown as Invoice[]);
    setCustomers((cust.data ?? []) as Customer[]);
    setSummary((sum.data ?? []) as Summary[]);
  }, [client, workspace.id]);

  useEffect(() => { void load(); }, [load]);

  async function markOverdue() {
    if (!canEdit) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: rpcError } = await client.rpc("mark_overdue_invoices", { p_organization_id: workspace.id });
    setBusy(false);
    if (rpcError) { setError(errorText(rpcError)); return; }
    setNotice(String(data ?? 0) + " invoice(s) marked overdue.");
    await load();
  }

  async function recordPayment() {
    const value = Number(amount);
    if (!canEdit || !invoiceId || !(value > 0)) { setError("Choose an invoice and enter an amount above zero."); return; }
    setBusy(true); setError(""); setNotice("");
    const { data, error: rpcError } = await client.rpc("record_invoice_payment", {
      p_invoice_id: invoiceId, p_amount: value, p_payment_date: paidOn,
      p_payment_method: method.trim() || null, p_reference: reference.trim() || null
    });
    setBusy(false);
    if (rpcError) { setError(errorText(rpcError)); return; }
    const result = data as { balance: number; status: string };
    setNotice("Payment recorded. Balance left: " + money(Number(result.balance), "USD") + " (" + result.status.replace("_", " ") + ").");
    setAmount(""); setReference("");
    await load();
  }

  async function loadHistory(customerId: string) {
    setHistoryCustomer(customerId);
    if (!customerId) { setHistory([]); return; }
    const { data, error: rpcError } = await client.rpc("customer_payment_history", { p_organization_id: workspace.id, p_customer_id: customerId });
    if (rpcError) { setError(errorText(rpcError)); return; }
    setHistory((data ?? []) as History[]);
  }

  const chosen = invoices.find(item => item.id === invoiceId) ?? null;

  return (
    <div className="mt-7 space-y-6">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-danger-bg px-4 py-3 text-xs text-danger-ink">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <div className="grid gap-3 sm:grid-cols-3">
        {summary.length ? summary.map(row => (
          <section key={row.currency} className="panel p-4">
            <p className="text-xs text-muted">Outstanding · {row.currency}</p>
            <p className="mt-4 font-display text-2xl font-semibold">{money(Number(row.outstanding_amount), row.currency)}</p>
            <p className="mt-1 text-[11px] text-muted">{row.open_invoice_count} open · {row.overdue_invoice_count} overdue</p>
          </section>
        )) : <section className="panel p-4"><p className="text-xs text-muted">Outstanding</p><p className="mt-4 font-display text-2xl font-semibold">{money(0, workspace.default_currency)}</p><p className="mt-1 text-[11px] text-muted">No open invoices</p></section>}
      </div>

      <section className="panel p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><p className="eyebrow">Open invoices</p><h2 className="mt-1 font-display text-xl font-semibold">What is owed</h2></div>
          {canEdit && <button onClick={markOverdue} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold disabled:opacity-60">{busy ? <LoaderCircle size={13} className="animate-spin"/> : <CheckCircle2 size={13}/>}Update overdue invoices</button>}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">Invoice</th><th className="py-2 pr-3 font-semibold">Client</th><th className="py-2 pr-3 font-semibold">Due</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 text-right font-semibold">Balance</th></tr></thead>
            <tbody className="divide-y divide-line">
              {invoices.map(item => (
                <tr key={item.id} onClick={() => setInvoiceId(item.id)} className={"cursor-pointer " + (invoiceId === item.id ? "bg-surface-soft" : "")}>
                  <td className="py-3 pr-3 text-xs font-semibold">{item.invoice_number}</td>
                  <td className="py-3 pr-3 text-xs text-muted">{item.customers?.name ?? "Client"}</td>
                  <td className="py-3 pr-3 text-xs text-muted">{item.due_date ?? "No date"}</td>
                  <td className="py-3 pr-3 text-xs capitalize">{item.status === "overdue" ? <span className="font-semibold text-accent-strong">Overdue</span> : item.status.replace("_", " ")}</td>
                  <td className="py-3 text-right text-xs font-semibold">{money(Number(item.total_amount) - Number(item.amount_paid), item.currency)}</td>
                </tr>
              ))}
              {!invoices.length && <tr><td colSpan={5} className="py-8 text-center text-xs text-muted">Nothing is owed. Issued invoices appear here until they are paid.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {canEdit && (
        <section className="panel p-5">
          <div className="flex items-center gap-2"><Wallet size={15} className="text-accent-strong"/><p className="eyebrow">Record a payment</p></div>
          <p className="mt-1 text-xs text-muted">{chosen ? "Recording against " + chosen.invoice_number + " · balance " + money(Number(chosen.total_amount) - Number(chosen.amount_paid), chosen.currency) : "Select an invoice above first."}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount" className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
            <input type="date" value={paidOn} onChange={e => setPaidOn(e.target.value)} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
            <input value={method} maxLength={60} onChange={e => setMethod(e.target.value)} placeholder="Method" className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
            <input value={reference} maxLength={120} onChange={e => setReference(e.target.value)} placeholder="Reference" className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"/>
            <button onClick={recordPayment} disabled={busy || !invoiceId} className="min-h-10 rounded-lg bg-accent px-3 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">Record payment</button>
          </div>
        </section>
      )}

      <section className="panel p-5">
        <p className="eyebrow">Payment history</p>
        <h2 className="mt-1 font-display text-xl font-semibold">By client</h2>
        <select value={historyCustomer} onChange={e => loadHistory(e.target.value)} className="mt-4 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:w-72">
          <option value="">Choose a client</option>
          {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="mt-4 divide-y divide-line">
          {history.map((item, index) => (
            <div key={index} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="text-xs font-semibold">{item.invoice_number}</p><p className="text-[11px] text-muted">{item.payment_date} · {item.method ?? "no method"}{item.reference ? " · " + item.reference : ""}</p></div>
              <span className="shrink-0 text-xs font-semibold">{money(Number(item.amount), item.currency)}</span>
            </div>
          ))}
          {historyCustomer && !history.length && <p className="py-6 text-center text-xs text-muted">No payments from this client yet.</p>}
        </div>
      </section>
    </div>
  );
}
