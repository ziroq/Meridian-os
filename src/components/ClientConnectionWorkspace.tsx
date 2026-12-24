import { useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { CheckCircle2, Copy, KeyRound, LoaderCircle, RefreshCw } from "lucide-react";

type Props = {
  client: SupabaseClient;
  workspace: { id: string; name: string; role: string; default_currency: string };
  session: Session;
};

type Report = {
  enquiries: number;
  enquiries_by_source: Record<string, number>;
  contacted: number;
  unanswered: number;
  median_minutes_to_first_contact: number | null;
  qualified: number;
  deals_won: number;
  won_value: number;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

function snippetFor(keyCard: string) {
  return `<form id="meridian-enquiry">
  <input name="name" placeholder="Your name" required />
  <input name="email" type="email" placeholder="Email" />
  <input name="phone" placeholder="Phone" />
  <textarea name="message" placeholder="How can we help?"></textarea>
  <button type="submit">Send</button>
</form>
<script>
document.getElementById("meridian-enquiry").addEventListener("submit", async function (event) {
  event.preventDefault();
  var form = event.target;
  var data = new FormData(form);
  await fetch("${supabaseUrl}/rest/v1/rpc/intake_lead", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": "${publishableKey}",
      "Authorization": "Bearer ${publishableKey}"
    },
    body: JSON.stringify({
      p_key: "${keyCard}",
      p_name: data.get("name"),
      p_email: data.get("email"),
      p_phone: data.get("phone"),
      p_message: data.get("message"),
      p_submission_id: crypto.randomUUID(),
      p_source: "website",
      p_source_detail: "Website contact form"
    })
  });
  form.innerHTML = "<p>Thanks. Someone will be in touch shortly.</p>";
});
</script>`;
}

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}

export default function ClientConnectionWorkspace({ client, workspace }: Props) {
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const [label, setLabel] = useState("Website contact form");
  const [keyCard, setKeyCard] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [days, setDays] = useState(7);
  const [report, setReport] = useState<Report | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  async function createKey() {
    if (!canManage || label.trim().length < 1) return;
    setBusy(true); setError(""); setKeyCard(null);
    const { data, error: rpcError } = await client.rpc("create_intake_key", {
      p_organization_id: workspace.id, p_label: label.trim()
    });
    setBusy(false);
    if (rpcError) setError(errorText(rpcError));
    else setKeyCard(typeof data === "string" ? data : null);
  }

  async function loadReport() {
    setReportBusy(true); setError("");
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 3600 * 1000);
    const { data, error: rpcError } = await client.rpc("client_weekly_report", {
      p_organization_id: workspace.id, p_from: from.toISOString(), p_to: to.toISOString()
    });
    setReportBusy(false);
    if (rpcError) { setError(errorText(rpcError)); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setReport(row as Report);
  }

  async function copy(text: string, which: string) {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(""), 1800);
  }

  const sources = report ? Object.entries(report.enquiries_by_source ?? {}) : [];

  return (
    <div className="mt-7 space-y-6">
      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-danger-bg px-4 py-3 text-xs text-danger-ink">{error}</div>}

      <section className="panel p-6">
        <p className="eyebrow">Step 1 · Connect a website</p>
        <h2 className="mt-2 font-display text-2xl font-semibold">Create a key card for this website</h2>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-muted">A key card lets one website send enquiries into this workspace, and nothing else. You see it once. Copy it straight into the website's code.</p>
        {canManage ? (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input value={label} maxLength={80} onChange={e => setLabel(e.target.value)} placeholder="Name this connection" className="min-h-11 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm outline-none focus:border-accent"/>
            <button onClick={createKey} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{busy ? <LoaderCircle className="animate-spin" size={15}/> : <KeyRound size={15}/>}Create key card</button>
          </div>
        ) : (
          <p className="mt-5 text-xs text-muted">Only owners and admins can create key cards.</p>
        )}

        {keyCard && (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl bg-surface-soft p-4">
              <p className="text-xs font-semibold">Your key card (copy it now; it will not be shown again)</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="block flex-1 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-[11px]">{keyCard}</code>
                <button onClick={() => copy(keyCard, "key")} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold">{copied === "key" ? <CheckCircle2 size={14}/> : <Copy size={14}/>}{copied === "key" ? "Copied" : "Copy key"}</button>
              </div>
            </div>
            <div className="rounded-xl bg-surface-soft p-4">
              <p className="text-xs font-semibold">Paste this into the website, where the contact form should be</p>
              <p className="mt-1 text-[11px] text-muted">It creates a working enquiry form that sends each enquiry into this workspace as a new lead.</p>
              <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-canvas p-3 font-mono text-[11px] leading-5">{snippetFor(keyCard)}</pre>
              <button onClick={() => copy(snippetFor(keyCard), "code")} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas">{copied === "code" ? <CheckCircle2 size={14}/> : <Copy size={14}/>}{copied === "code" ? "Copied" : "Copy code"}</button>
            </div>
          </div>
        )}
      </section>

      <section className="panel p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow">Step 2 · Weekly report</p>
            <h2 className="mt-2 font-display text-2xl font-semibold">What this workspace's enquiries are doing</h2>
          </div>
          <div className="flex items-center gap-2">
            <select value={days} onChange={e => setDays(Number(e.target.value))} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs">
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <button onClick={loadReport} disabled={reportBusy} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{reportBusy ? <LoaderCircle className="animate-spin" size={13}/> : <RefreshCw size={13}/>}Show report</button>
          </div>
        </div>

        {report ? (
          <div className="mt-6 space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg bg-surface-soft p-4"><p className="text-xs text-muted">Enquiries</p><p className="mt-2 font-display text-2xl font-semibold">{report.enquiries}</p></div>
              <div className="rounded-lg bg-surface-soft p-4"><p className="text-xs text-muted">Median minutes to first contact</p><p className="mt-2 font-display text-2xl font-semibold">{report.median_minutes_to_first_contact == null ? "No contacts yet" : Math.round(Number(report.median_minutes_to_first_contact))}</p></div>
              <div className="rounded-lg bg-surface-soft p-4"><p className="text-xs text-muted">Still unanswered</p><p className="mt-2 font-display text-2xl font-semibold">{report.unanswered}</p></div>
              <div className="rounded-lg bg-surface-soft p-4"><p className="text-xs text-muted">Deals won</p><p className="mt-2 font-display text-2xl font-semibold">{report.deals_won}</p></div>
            </div>
            <div>
              <p className="eyebrow">Where enquiries came from</p>
              {sources.length ? (
                <table className="mt-3 w-full text-left">
                  <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-2 font-semibold">Source</th><th className="py-2 text-right font-semibold">Enquiries</th></tr></thead>
                  <tbody className="divide-y divide-line">{sources.map(([name, count]) => <tr key={name}><td className="py-2 text-xs capitalize">{name}</td><td className="py-2 text-right text-xs font-semibold">{count}</td></tr>)}</tbody>
                </table>
              ) : <p className="mt-3 text-xs text-muted">No enquiries in this period.</p>}
            </div>
            <p className="text-[11px] text-muted">"First contact" means the first time a person moved the lead to "contacted". Automatic replies are not part of this report yet.</p>
          </div>
        ) : (
          <p className="mt-6 text-xs text-muted">Choose a period and press Show report.</p>
        )}
      </section>
    </div>
  );
}
