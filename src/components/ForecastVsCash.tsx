import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; default_currency: string };
};

type Row = { currency: string; won_value: number; invoiced_value: number; cash_collected: number; uncollected_invoiced: number };

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value); }
  catch { return currency + " " + Math.round(value).toLocaleString(); }
}

export default function ForecastVsCash({ client, workspace }: Props) {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      const to = new Date();
      const from = new Date(to.getTime() - days * 24 * 3600 * 1000);
      const { data, error: rpcError } = await client.rpc("revenue_vs_cash", {
        p_organization_id: workspace.id,
        p_from: from.toISOString().slice(0, 10),
        p_to: to.toISOString().slice(0, 10)
      });
      if (!active) return;
      setLoading(false);
      if (rpcError) { setError(rpcError.message); return; }
      setRows((data ?? []) as Row[]);
    }
    void load();
    return () => { active = false; };
  }, [client, workspace.id, days]);

  return (
    <section className="panel p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="eyebrow">Forecast against cash</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Won and invoiced, compared with money received</h2>
          <p className="mt-1 text-xs text-muted">Won deals, invoices issued and payments received in the period. Uncollected is what the invoices issued in the period still owe.</p>
        </div>
        <select value={days} onChange={e => setDays(Number(e.target.value))} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs">
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 12 months</option>
        </select>
      </div>
      {error && <p role="alert" className="mt-4 text-xs text-danger-ink">{error}</p>}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left">
          <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 pr-3 font-semibold">Currency</th><th className="py-2 pr-3 text-right font-semibold">Won</th><th className="py-2 pr-3 text-right font-semibold">Invoiced</th><th className="py-2 pr-3 text-right font-semibold">Cash collected</th><th className="py-2 text-right font-semibold">Still uncollected</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(row => (
              <tr key={row.currency}>
                <td className="py-3 pr-3 text-xs font-semibold">{row.currency}</td>
                <td className="py-3 pr-3 text-right text-xs">{money(Number(row.won_value), row.currency)}</td>
                <td className="py-3 pr-3 text-right text-xs">{money(Number(row.invoiced_value), row.currency)}</td>
                <td className="py-3 pr-3 text-right text-xs font-semibold">{money(Number(row.cash_collected), row.currency)}</td>
                <td className="py-3 text-right text-xs">{Number(row.uncollected_invoiced) > 0 ? <span className="font-semibold text-accent-strong">{money(Number(row.uncollected_invoiced), row.currency)}</span> : money(0, row.currency)}</td>
              </tr>
            ))}
            {!rows.length && !loading && <tr><td colSpan={5} className="py-8 text-center text-xs text-muted">No won deals, invoices or payments in this period yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
