import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity, ArrowDownRight, ArrowUpRight, BriefcaseBusiness, Building2,
  CheckCircle2, ChevronDown, FileText, LayoutDashboard,
  LoaderCircle, LogOut, Menu, Plus, Settings2, ShieldCheck, Users,
  Wallet, Workflow, X
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import WorkflowManager from "./components/WorkflowManager";

type Workspace = { id: string; name: string; slug: string; default_currency: string; role: string };
type Customer = { id: string; name: string; email: string | null; lifecycle_status: string; created_at: string };
type Lead = { id: string; full_name: string; email: string | null; phone: string | null; source: string | null; status: string; notes: string | null; created_at: string };
type Invoice = { id: string; invoice_number: string; status: string; currency: string; total_amount: number; amount_paid: number; due_date: string | null; customers?: { name: string } | null };
type AuditEvent = { id: string; action: string; entity_type: string | null; created_at: string; actor_user_id: string | null };

const nav = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Demand", icon: ArrowUpRight },
  { label: "Revenue & customers", icon: Users },
  { label: "Operations", icon: BriefcaseBusiness },
  { label: "Cash", icon: Wallet },
  { label: "Intelligence", icon: Activity },
  { label: "Workflows", icon: Workflow },
  { label: "Integrations", icon: Plus },
  { label: "Team", icon: Building2 },
  { label: "Reports", icon: FileText },
  { label: "Settings", icon: Settings2 }
];

const descriptions: Record<string, string> = {
  "Overview": "A live operating picture of the work moving your business forward.",
  "Demand": "Capture demand and preserve the source of every opportunity.",
  "Revenue & customers": "Keep customer identity, opportunities and conversations connected.",
  "Operations": "Coordinate projects, milestones, tasks and delivery commitments.",
  "Cash": "Track invoices, due dates, payments and receivables with evidence.",
  "Intelligence": "Surface exceptions from the records your team actually maintains.",
  "Workflows": "Define controlled workflows with approvals and execution history.",
  "Integrations": "Connect external systems without surrendering control of your data.",
  "Team": "Manage workspace membership and access.",
  "Reports": "Review traceable operating measures from your connected records.",
  "Settings": "Configure your organisation and workspace."
};

function slugify(value: string) {
  const base = value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "workspace";
  return base + "-" + crypto.randomUUID().slice(0, 6);
}
function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value); }
  catch { return currency + " " + Math.round(value).toLocaleString(); }
}
function dateLabel(value: string | null) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(value + "T00:00:00"));
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [page, setPage] = useState("Overview");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [activity, setActivity] = useState<AuditEvent[]>([]);
  const [recordCounts, setRecordCounts] = useState<{customer_count:number;lead_count:number;open_opportunity_count:number;active_project_count:number;open_task_count:number} | null>(null);
  const [cashSummary, setCashSummary] = useState<Array<{currency:string;open_invoice_count:number;overdue_invoice_count:number;outstanding_amount:number}>>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadSource, setLeadSource] = useState("website");
  const [leadNotes, setLeadNotes] = useState("");
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [invoiceCustomer, setInvoiceCustomer] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceDue, setInvoiceDue] = useState("");
  const [saving, setSaving] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadWorkspaces = useCallback(async () => {
    if (!supabase || !session?.user) return;
    const { data: memberships, error: membershipError } = await supabase
      .from("organization_memberships").select("organization_id, role").eq("user_id", session.user.id);
    if (membershipError) { setError(membershipError.message); return; }
    const ids = (memberships ?? []).map(row => row.organization_id);
    if (!ids.length) { setWorkspaces([]); setWorkspace(null); return; }
    const { data, error: orgError } = await supabase.from("organizations")
      .select("id,name,slug,default_currency").in("id", ids).order("created_at", { ascending: true });
    if (orgError) { setError(orgError.message); return; }
    const mapped = (data ?? []).map(org => ({
      ...org, role: memberships?.find(m => m.organization_id === org.id)?.role ?? "member"
    })) as Workspace[];
    setWorkspaces(mapped);
    setWorkspace(current => mapped.find(item => item.id === current?.id) ?? mapped[0] ?? null);
  }, [session?.user?.id]);

  useEffect(() => { if (session) void loadWorkspaces(); else { setWorkspaces([]); setWorkspace(null); } }, [session, loadWorkspaces]);

  const loadDashboard = useCallback(async () => {
    if (!supabase || !workspace) return;
    setLoadingData(true); setError("");
    const [customerResult, leadResult, invoiceResult, activityResult, countsResult, cashResult] = await Promise.all([
      supabase.from("customers").select("id,name,email,lifecycle_status,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(8),
      supabase.from("leads").select("id,full_name,email,phone,source,status,notes,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(100),
      supabase.from("invoices").select("id,invoice_number,status,currency,total_amount,amount_paid,due_date,customers(name)").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(100),
      supabase.from("audit_logs").select("id,action,entity_type,created_at,actor_user_id").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(8),
      supabase.rpc("workspace_record_counts", { p_organization_id: workspace.id }),
      supabase.rpc("workspace_cash_summary", { p_organization_id: workspace.id })
    ]);
    if (customerResult.error) setError(customerResult.error.message);
    else setCustomers((customerResult.data ?? []) as Customer[]);
    if (leadResult.error) setError(leadResult.error.message);
    else setLeads((leadResult.data ?? []) as Lead[]);
    if (invoiceResult.error) setError(invoiceResult.error.message);
    else setInvoices((invoiceResult.data ?? []) as unknown as Invoice[]);
    if (activityResult.error) setError(activityResult.error.message);
    else setActivity((activityResult.data ?? []) as AuditEvent[]);
    if (countsResult.error) setError(countsResult.error.message);
    else setRecordCounts(countsResult.data?.[0] ?? null);
    if (cashResult.error) setError(cashResult.error.message);
    else setCashSummary((cashResult.data ?? []) as Array<{currency:string;open_invoice_count:number;overdue_invoice_count:number;outstanding_amount:number}>);
    setLoadingData(false);
  }, [workspace?.id]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setAuthBusy(true); setError(""); setMessage("");
    if (authMode === "signup") {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin }
      });
      setAuthBusy(false);
      if (signUpError) setError(signUpError.message);
      else if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setAuthMode("signin");
        setMessage("An account may already exist with this email. Sign in instead, or reset your password.");
      } else if (!data.session) {
        setMessage("Confirmation email requested. Open its link to return directly to Meridian and finish signing in.");
      } else {
        setMessage("Account created. Your Meridian workspace is ready to set up.");
      }
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setAuthBusy(false);
    if (signInError) setError(signInError.message);
    else setMessage("Signed in.");
  }

  async function signInWithGoogle() {
    if (!supabase) return;
    setAuthBusy(true); setError(""); setMessage("");
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin }
    });
    if (oauthError) { setError(oauthError.message); setAuthBusy(false); }
  }

  async function sendPasswordReset() {
    if (!supabase || !email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setAuthBusy(true); setError(""); setMessage("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin
    });
    setAuthBusy(false);
    if (resetError) setError(resetError.message);
    else setMessage("If an account is registered with this email, a password-reset link will be sent. The link returns you to Meridian.");
  }

  async function updateRecoveryPassword(event: FormEvent) {
    event.preventDefault();
    if (!supabase || newPassword.length < 8) return;
    setAuthBusy(true); setError(""); setMessage("");
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    setAuthBusy(false);
    if (updateError) setError(updateError.message);
    else {
      setRecoveryMode(false); setNewPassword("");
      setMessage("Your password has been updated.");
    }
  }

  async function createWorkspace(event: FormEvent) {
    event.preventDefault(); if (!supabase || !session || workspaceName.trim().length < 2) return;
    setLoadingWorkspace(true); setError("");
    const { error: createError } = await supabase.rpc("create_workspace", {
      p_name: workspaceName.trim(),
      p_slug: slugify(workspaceName)
    });
    if (createError) {
      setError(createError.message);
      setLoadingWorkspace(false);
      return;
    }
    setWorkspaceName("");
    await loadWorkspaces();
    setLoadingWorkspace(false);
  }

  async function addLead(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !workspace || !session || !leadName.trim()) return;
    setSaving(true); setError("");
    const { error: insertError } = await supabase.from("leads").insert({
      organization_id: workspace.id,
      full_name: leadName.trim(),
      email: leadEmail.trim() || null,
      phone: leadPhone.trim() || null,
      source: leadSource.trim() || null,
      status: "new",
      notes: leadNotes.trim() || null,
      owner_user_id: session.user.id,
      created_by: session.user.id
    });
    if (insertError) setError(insertError.message);
    else {
      setLeadName(""); setLeadEmail(""); setLeadPhone(""); setLeadSource("website"); setLeadNotes("");
      setShowLeadForm(false); await loadDashboard();
    }
    setSaving(false);
  }

  async function addCustomer(event: FormEvent) {
    event.preventDefault(); if (!supabase || !workspace || !session || !customerName.trim()) return;
    setSaving(true); setError("");
    const { error: insertError } = await supabase.from("customers").insert({
      organization_id: workspace.id, name: customerName.trim(), email: customerEmail.trim() || null, created_by: session.user.id
    });
    if (insertError) setError(insertError.message);
    else { setCustomerName(""); setCustomerEmail(""); setShowCustomerForm(false); await loadDashboard(); }
    setSaving(false);
  }

  async function addInvoice(event: FormEvent) {
    event.preventDefault(); if (!supabase || !workspace || !session || !invoiceCustomer || !invoiceNumber.trim() || !Number.isFinite(Number(invoiceAmount)) || Number(invoiceAmount) <= 0) return;
    setSaving(true); setError("");
    const amount = Number(invoiceAmount);
    const { error: insertError } = await supabase.from("invoices").insert({
      organization_id: workspace.id, customer_id: invoiceCustomer, invoice_number: invoiceNumber.trim(),
      status: "issued", currency: workspace.default_currency, issue_date: new Date().toISOString().slice(0,10),
      due_date: invoiceDue || null, subtotal: amount, total_amount: amount, amount_paid: 0, created_by: session.user.id
    });
    if (insertError) setError(insertError.message);
    else { setInvoiceNumber(""); setInvoiceAmount(""); setInvoiceDue(""); setShowInvoiceForm(false); await loadDashboard(); }
    setSaving(false);
  }

  async function signOut() { if (supabase) await supabase.auth.signOut(); }

  const metrics = useMemo(() => ({
    customers: Number(recordCounts?.customer_count ?? 0),
    openInvoices: cashSummary.reduce((sum, item) => sum + Number(item.open_invoice_count), 0),
    overdue: cashSummary.reduce((sum, item) => sum + Number(item.overdue_invoice_count), 0),
    balances: Object.fromEntries(cashSummary.filter(item => Number(item.open_invoice_count) > 0).map(item => [item.currency, Number(item.outstanding_amount)]))
  }), [recordCounts, cashSummary]);

  if (!isSupabaseConfigured) return <ConfigurationScreen />;
  if (!authReady) return <LoadingScreen label="Connecting securely to Meridian…" />;
  if (recoveryMode && session) return <PasswordRecoveryScreen password={newPassword} setPassword={setNewPassword} busy={authBusy} error={error} onSubmit={updateRecoveryPassword} />;
  if (!session) return showAuth ? <AuthScreen onBack={() => setShowAuth(false)} onGoogle={signInWithGoogle} onForgotPassword={sendPasswordReset} mode={authMode} setMode={setAuthMode} email={email} setEmail={setEmail} password={password} setPassword={setPassword} busy={authBusy} error={error} message={message} onSubmit={submitAuth} /> : <PublicLanding onSignIn={() => { setAuthMode("signin"); setShowAuth(true); setError(""); setMessage(""); }} onGetStarted={() => { setAuthMode("signup"); setShowAuth(true); setError(""); setMessage(""); }} />;

  const sidebar = (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-[72px] items-center gap-3 border-b border-line px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#403836] text-[#F5F4F0] font-display text-xl">M</div>
        <div><div className="font-display text-[18px] font-semibold tracking-[-.04em]">meridian</div><div className="text-[9px] uppercase tracking-[.16em] text-muted">Business execution OS</div></div>
        <button className="ml-auto rounded-lg p-2 lg:hidden" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={16}/></button>
      </div>
      <div className="border-b border-line p-4">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas p-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8C0A9] text-accent-strong"><Building2 size={16}/></div>
          <div className="min-w-0 flex-1"><select aria-label="Switch workspace" value={workspace?.id ?? ""} onChange={e=>setWorkspace(workspaces.find(item=>item.id===e.target.value) ?? null)} className="w-full truncate bg-transparent text-xs font-semibold outline-none">{workspaces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><p className="text-[10px] text-muted">{workspace ? workspace.role + " · " + workspace.default_currency : "Setup required"}</p></div>
          <ChevronDown size={14} className="text-muted"/>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.16em] text-muted">Workspace</p>
        <div className="space-y-1">{nav.map(item => { const Icon=item.icon; return <button key={item.label} onClick={() => {setPage(item.label);setMobileNav(false);}} className={"nav-item "+(page===item.label?"nav-item-active":"")}><Icon size={16}/><span>{item.label}</span></button>; })}</div>
      </nav>
      <div className="border-t border-line p-3">
        <div className="rounded-xl bg-surface-soft p-3"><div className="flex items-center gap-2 text-accent-strong"><ShieldCheck size={15}/><span className="text-[11px] font-semibold">Evidence first</span></div><p className="mt-1 text-[10px] leading-4 text-muted">Metrics come from your workspace records. No activity is fabricated.</p></div>
        <button onClick={signOut} className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted hover:bg-canvas"><LogOut size={15}/>Sign out</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line lg:block">{sidebar}</aside>
      {mobileNav && <div className="fixed inset-0 z-40 bg-black/20 lg:hidden" onClick={() => setMobileNav(false)}><aside className="h-full w-[min(290px,86vw)] shadow-xl" onClick={e=>e.stopPropagation()}>{sidebar}</aside></div>}
      <div className="min-h-screen lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-7">
          <div className="flex items-center gap-3"><button onClick={()=>setMobileNav(true)} className="rounded-lg p-2 lg:hidden" aria-label="Open navigation"><Menu size={18}/></button><div><p className="text-[10px] text-muted">Workspace / {page}</p><p className="text-[10px] text-muted">Business execution, made clear.</p></div></div>
          <div className="flex items-center gap-3"><span className="hidden text-[11px] text-muted sm:block">{session.user.email}</span><button onClick={signOut} aria-label="Sign out" className="rounded-lg p-2 text-muted hover:bg-canvas"><LogOut size={16}/></button></div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="eyebrow">{page==="Overview"?"Workspace overview":"Business engine"}</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-.045em]">{page}</h1><p className="mt-1 text-xs text-muted">{descriptions[page]}</p></div>{workspace && <span className="text-[10px] text-muted">{workspace.name} · {workspace.default_currency}</span>}</div>
          {error && <div role="alert" className="mt-5 rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}<button className="ml-3 underline" onClick={()=>setError("")}>Dismiss</button></div>}
          {!workspace ? (
            <section className="panel mt-7 max-w-2xl p-6"><p className="eyebrow">First-time setup</p><h2 className="mt-2 font-display text-2xl font-semibold">Create your business workspace</h2><p className="mt-2 text-xs leading-5 text-muted">Your organisation is the security boundary for customers, invoices, team records and workflows.</p><form onSubmit={createWorkspace} className="mt-5 flex flex-col gap-3 sm:flex-row"><input required minLength={2} maxLength={120} value={workspaceName} onChange={e=>setWorkspaceName(e.target.value)} placeholder="Business or organisation name" className="min-h-11 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm outline-none focus:border-accent"/><button disabled={loadingWorkspace} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{loadingWorkspace?<LoaderCircle className="animate-spin" size={15}/>:<Plus size={15}/>}Create workspace</button></form></section>
          ) : page==="Demand" ? (
            <>
              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                <Metric label="Total leads" value={String(leads.length)} note="Records in this workspace" icon={<Users size={16}/>}/>
                <Metric label="New leads" value={String(leads.filter(lead=>lead.status==="new").length)} note="Awaiting first qualification" icon={<ArrowUpRight size={16}/>}/>
                <Metric label="Lead sources" value={String(new Set(leads.map(lead=>lead.source).filter(Boolean)).size)} note="Distinct recorded sources" icon={<Activity size={16}/>}/>
              </div>
              <section className="panel mt-5 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div><p className="eyebrow">Demand capture</p><h2 className="mt-1 font-display text-xl font-semibold">Lead pipeline</h2><p className="mt-1 text-xs text-muted">Capture every prospect with its source, owner and follow-up context.</p></div>
                  <button onClick={()=>setShowLeadForm(v=>!v)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>Add lead</button>
                </div>
                {showLeadForm && <form onSubmit={addLead} className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4 sm:grid-cols-2">
                  <label className="text-[11px] font-medium">Full name<input required maxLength={160} value={leadName} onChange={e=>setLeadName(e.target.value)} placeholder="Prospect name" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
                  <label className="text-[11px] font-medium">Email<input type="email" maxLength={254} value={leadEmail} onChange={e=>setLeadEmail(e.target.value)} placeholder="name@company.com" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
                  <label className="text-[11px] font-medium">Phone<input maxLength={40} value={leadPhone} onChange={e=>setLeadPhone(e.target.value)} placeholder="Phone number" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
                  <label className="text-[11px] font-medium">Lead source<select value={leadSource} onChange={e=>setLeadSource(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"><option value="website">Website</option><option value="referral">Referral</option><option value="social">Social media</option><option value="outbound">Outbound</option><option value="advertising">Advertising</option><option value="event">Event</option><option value="other">Other</option></select></label>
                  <label className="text-[11px] font-medium sm:col-span-2">Context / notes<textarea maxLength={4000} rows={3} value={leadNotes} onChange={e=>setLeadNotes(e.target.value)} placeholder="What did this prospect ask for? Any useful context for the next interaction?" className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
                  <div className="flex gap-2 sm:col-span-2"><button disabled={saving} className="rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-60">{saving?"Saving…":"Save lead"}</button><button type="button" onClick={()=>setShowLeadForm(false)} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button></div>
                </form>}
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left">
                    <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-3 pr-3 font-semibold">Prospect</th><th className="py-3 pr-3 font-semibold">Source</th><th className="py-3 pr-3 font-semibold">Status</th><th className="py-3 pr-3 font-semibold">Added</th></tr></thead>
                    <tbody className="divide-y divide-line">{leads.map(lead=><tr key={lead.id}><td className="py-3 pr-3"><p className="text-xs font-semibold">{lead.full_name}</p><p className="mt-1 text-[10px] text-muted">{lead.email||lead.phone||"No contact details"}</p></td><td className="py-3 pr-3 text-xs capitalize">{(lead.source||"unknown").replaceAll("_"," ")}</td><td className="py-3 pr-3"><span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] capitalize text-muted">{lead.status.replaceAll("_"," ")}</span></td><td className="py-3 pr-3 text-[10px] text-muted">{new Date(lead.created_at).toLocaleDateString()}</td></tr>)}{!leads.length&&<tr><td colSpan={4}><Empty text={loadingData?"Loading leads…":"No leads captured yet. Add your first prospect to start building the demand pipeline."}/></td></tr>}</tbody>
                  </table>
                </div>
              </section>
            </>
          ) : page==="Workflows" && import.meta.env.VITE_ENABLE_WORKFLOW_UI === "true" && workspace ? (
            <WorkflowManager organizationId={workspace.id} role={workspace.role}/>
          ) : page==="Workflows" ? (
            <section className="panel mt-7 max-w-3xl p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-soft text-muted"><Workflow size={18}/></div>
              <p className="eyebrow mt-4">Stage 5.2 · API deployed</p>
              <h2 className="mt-2 font-display text-xl font-semibold">Workflow management is awaiting live authorization tests.</h2>
              <p className="mt-2 text-xs leading-6 text-muted">The secure workflow API is deployed. The application interface is prepared but remains disabled until authenticated owner/admin workflow creation and update tests, plus member/viewer access-denial tests, pass.</p>
              <div className="mt-5 rounded-xl border border-line bg-surface-soft p-4">
                <p className="text-[11px] font-semibold">Current safeguards</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-5 text-muted">
                  <li>API gateway requires a valid Supabase JWT.</li>
                  <li>Workflow writes require an owner or admin role.</li>
                  <li>Every request is scoped to the active organization.</li>
                  <li>Workflow updates require the expected version.</li>
                </ul>
              </div>
            </section>
          ) : page==="Overview" || page==="Cash" || page==="Revenue & customers" ? (
            <>
              <section className="relative mt-7 overflow-hidden rounded-2xl bg-[#403836] px-5 py-7 text-[#F5F4F0] sm:px-7"><div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-[#F8C0A9]/20"/><p className="relative text-[9px] font-semibold uppercase tracking-[.2em] text-[#F8C0A9]">Meridian operating system</p><h2 className="relative mt-4 max-w-2xl font-display text-3xl leading-tight tracking-[-.04em] sm:text-4xl">Keep every customer moving from first contact to collected cash.</h2><p className="relative mt-3 max-w-xl text-xs leading-6 text-[#E2DAD2]">One connected operating picture for demand, conversion, delivery and collections. Start with reliable customer and cash records.</p></section>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric label="Customers in view" value={String(metrics.customers)} note="Current workspace records" icon={<Users size={16}/>}/>
                <Metric label="Open invoices" value={String(metrics.openInvoices)} note="Unpaid issued invoices" icon={<FileText size={16}/>}/>
                <Metric label="Overdue invoices" value={String(metrics.overdue)} note="Due date has passed; balance remains" icon={<ArrowDownRight size={16}/>}/>
                <Metric label="Cash outstanding" value={Object.entries(metrics.balances).length ? Object.entries(metrics.balances).map(([c,v])=>money(v,c)).join(" · ") : money(0,workspace.default_currency)} note="Outstanding balances, grouped by currency" icon={<Wallet size={16}/>}/>
              </div>
              <div className="mt-7 grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
                <section className="panel p-5"><div className="flex items-center justify-between"><div><p className="eyebrow">Customer records</p><h2 className="mt-1 font-display text-xl font-semibold">Recent customers</h2></div><button onClick={()=>setShowCustomerForm(v=>!v)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[11px] font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>Add customer</button></div>
                  {showCustomerForm && <form onSubmit={addCustomer} className="mt-4 grid gap-2 rounded-xl bg-surface-soft p-3 sm:grid-cols-2"><input required value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Customer name" className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/><input type="email" value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} placeholder="Email (optional)" className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/><button disabled={saving} className="rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-canvas disabled:opacity-60">{saving?"Saving…":"Save customer"}</button></form>}
                  <div className="mt-4 divide-y divide-line">{customers.map(customer=><div key={customer.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-xs font-semibold">{customer.name}</p><p className="mt-1 truncate text-[10px] text-muted">{customer.email || "No email recorded"}</p></div><span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] text-muted">{customer.lifecycle_status}</span></div>)}{!customers.length && <Empty text={loadingData?"Loading customer records…":"No customers yet. Add your first customer to begin building the shared customer record."}/>}</div>
                </section>
                <section className="panel p-5"><div className="flex items-center justify-between"><div><p className="eyebrow">Cash engine</p><h2 className="mt-1 font-display text-xl font-semibold">Recent invoices</h2></div><button disabled={!customers.length} onClick={()=>setShowInvoiceForm(v=>!v)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-semibold text-ink hover:bg-canvas disabled:opacity-40"><Plus size={14}/>New invoice</button></div>
                  {showInvoiceForm && <form onSubmit={addInvoice} className="mt-4 space-y-2 rounded-xl bg-surface-soft p-3"><select required value={invoiceCustomer} onChange={e=>setInvoiceCustomer(e.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"><option value="">Choose customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><div className="grid grid-cols-2 gap-2"><input required value={invoiceNumber} onChange={e=>setInvoiceNumber(e.target.value)} placeholder="Invoice number" className="min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/><input required type="number" min="0.01" step="0.01" value={invoiceAmount} onChange={e=>setInvoiceAmount(e.target.value)} placeholder={"Amount ("+workspace.default_currency+")"} className="min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></div><input type="date" value={invoiceDue} onChange={e=>setInvoiceDue(e.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/><button disabled={saving} className="w-full rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-canvas disabled:opacity-60">{saving?"Saving…":"Record issued invoice"}</button></form>}
                  <div className="mt-4 divide-y divide-line">{invoices.slice(0,6).map(invoice=><div key={invoice.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-xs font-semibold">{invoice.invoice_number} · {invoice.customers?.name ?? "Customer"}</p><p className="mt-1 text-[10px] text-muted">Due {dateLabel(invoice.due_date)}</p></div><div className="text-right"><p className="text-xs font-semibold">{money(Number(invoice.total_amount)-Number(invoice.amount_paid),invoice.currency)}</p><p className="mt-1 text-[10px] text-muted">{invoice.status.replace("_"," ")}</p></div></div>)}{!invoices.length && <Empty text="No invoices recorded yet. Add a customer first, then record an issued invoice."/>}</div>
                </section>
              </div>
              <section className="panel mt-4 p-5"><div className="flex items-center gap-2"><Activity size={15} className="text-accent-strong"/><h2 className="font-display text-lg font-semibold">Business activity</h2></div><div className="mt-3 divide-y divide-line">{activity.map(item=><div key={item.id} className="flex items-center justify-between gap-3 py-2.5"><span className="text-xs">{item.action} · {item.entity_type ?? "record"}</span><span className="shrink-0 text-[10px] text-muted">{new Date(item.created_at).toLocaleString()}</span></div>)}{!activity.length && <Empty text="Database audit history will appear here as your team creates or updates records."/>}</div></section>
            </>
          ) : (
            <section className="panel mt-7 p-6"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-strong"><Workflow size={18}/></div><h2 className="mt-4 font-display text-xl font-semibold">{page} foundation</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-muted">{descriptions[page]} The shared data model, organisation boundary, audit history, event records, workflow definitions, approvals and durable job queue are established. This module is not marked operational until its complete user workflow and failure handling are implemented.</p><div className="mt-5 rounded-xl border border-line bg-surface-soft p-4"><p className="text-[11px] font-semibold">Foundation status</p><p className="mt-1 text-[11px] text-muted">Data and security foundation implemented; feature workflow not yet released.</p></div></section>
          )}
          <footer className="mt-10 flex justify-between border-t border-line pt-4 text-[10px] text-muted"><span>Meridian · Business Execution OS</span><span>{loadingData?"Syncing records…":"Connected workspace"}</span></footer>
        </main>
      </div>
    </div>
  );
}

function Metric({label,value,note,icon}:{label:string;value:string;note:string;icon:ReactNode}) {
  return <section className="panel p-4"><div className="flex items-start justify-between gap-2"><p className="text-xs text-muted">{label}</p><span className="rounded-lg bg-surface-soft p-2 text-accent-strong">{icon}</span></div><p className="mt-5 break-words font-display text-2xl font-semibold">{value}</p><p className="mt-1 text-[10px] text-muted">{note}</p></section>;
}
function Empty({text}:{text:string}) { return <div className="py-7 text-center text-xs leading-5 text-muted">{text}</div>; }
function LoadingScreen({label}:{label:string}) { return <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted"><LoaderCircle className="mr-3 animate-spin" size={18}/>{label}</div>; }
function ConfigurationScreen() {
  return <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10"><div className="panel w-full max-w-lg p-7"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink font-display text-xl text-canvas">M</div><p className="eyebrow mt-6">Meridian setup</p><h1 className="mt-2 font-display text-3xl font-semibold">Connect your workspace.</h1><p className="mt-3 text-xs leading-6 text-muted">The application is built, but this deployment has not been given its public Supabase connection settings. Add these two environment variables in your local <code>.env</code> file and Cloudflare Pages project settings for both Production and Preview, then redeploy.</p><div className="mt-5 rounded-xl bg-surface-soft p-4 font-mono text-xs leading-7"><p>VITE_SUPABASE_URL=…</p><p>VITE_SUPABASE_PUBLISHABLE_KEY=…</p></div><p className="mt-4 text-[11px] text-muted">Use the publishable key only. Never place a service-role or secret key in a browser environment variable.</p></div></div>;
}
function PublicLanding({onSignIn,onGetStarted}:{onSignIn:()=>void;onGetStarted:()=>void}) {
  return <div className="min-h-screen bg-canvas text-ink">
    <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
      <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#403836] font-display text-xl text-[#F5F4F0]">M</div><div><p className="font-display text-lg font-semibold tracking-[-.04em]">meridian</p><p className="text-[9px] uppercase tracking-[.16em] text-muted">Business execution OS</p></div></div>
      <button onClick={onSignIn} className="rounded-lg border border-line px-4 py-2.5 text-xs font-semibold hover:bg-surface">Sign in</button>
    </header>
    <main className="mx-auto max-w-7xl px-5 pb-20 pt-12 sm:px-8 sm:pt-20">
      <section className="grid items-center gap-12 lg:grid-cols-[1.15fr_.85fr]">
        <div><p className="eyebrow">The operating system for business execution</p><h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-[1.04] tracking-[-.055em] sm:text-6xl">Move every customer from first contact to collected cash.</h1><p className="mt-6 max-w-2xl text-sm leading-7 text-muted">Meridian connects the work between demand, customers, delivery and cash — giving your team one place to understand what needs to happen next and what has actually happened.</p><div className="mt-8 flex flex-wrap gap-3"><button onClick={onGetStarted} className="rounded-lg bg-accent px-5 py-3 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong">Get started</button><button onClick={onSignIn} className="rounded-lg border border-line px-5 py-3 text-xs font-semibold hover:bg-surface">Sign in to Meridian</button></div><p className="mt-4 text-[10px] text-muted">Explore the product before creating an account. No fabricated business metrics.</p></div>
        <div className="rounded-2xl bg-[#403836] p-6 text-[#F5F4F0] shadow-sm sm:p-8"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#F8C0A9]">One connected operating model</p><div className="mt-7 space-y-3">{[{n:"01",t:"Demand",d:"Capture and qualify incoming opportunities."},{n:"02",t:"Revenue & customers",d:"Keep customer context and commercial progress connected."},{n:"03",t:"Delivery",d:"Coordinate ownership, work and commitments."},{n:"04",t:"Cash",d:"Track invoices, payments and outstanding balances."},{n:"05",t:"Intelligence & workflows",d:"Turn verified business events into controlled next steps."}].map(item=><div key={item.n} className="flex gap-4 border-b border-white/10 pb-4 last:border-0 last:pb-0"><span className="pt-1 text-[10px] text-[#F8C0A9]">{item.n}</span><div><p className="text-sm font-semibold">{item.t}</p><p className="mt-1 text-xs leading-5 text-[#D8CEC8]">{item.d}</p></div></div>)}</div></div>
      </section>
      <section className="mt-20 grid gap-4 border-t border-line pt-8 sm:grid-cols-3"><div><p className="font-display text-lg font-semibold">One customer journey</p><p className="mt-2 text-xs leading-6 text-muted">Keep demand, commercial work, delivery and collections connected instead of scattered across disconnected tools.</p></div><div><p className="font-display text-lg font-semibold">Evidence before dashboards</p><p className="mt-2 text-xs leading-6 text-muted">Business measures are based on recorded workspace activity, not invented demo numbers.</p></div><div><p className="font-display text-lg font-semibold">Controlled execution</p><p className="mt-2 text-xs leading-6 text-muted">Build toward reliable workflows, clear approvals and traceable outcomes.</p></div></section>
    </main>
    <footer className="border-t border-line px-5 py-5 text-center text-[10px] text-muted">Meridian · Business Execution OS</footer>
  </div>;
}
function AuthScreen(props:{onBack:()=>void;onGoogle:()=>void;onForgotPassword:()=>void;mode:"signin"|"signup";setMode:(mode:"signin"|"signup")=>void;email:string;setEmail:(value:string)=>void;password:string;setPassword:(value:string)=>void;busy:boolean;error:string;message:string;onSubmit:(event:FormEvent)=>void}) {
  return <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10"><div className="panel w-full max-w-md p-7 sm:p-8"><button onClick={props.onBack} className="mb-5 text-xs text-muted underline underline-offset-4">Back to Meridian</button><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink font-display text-xl text-canvas">M</div><p className="eyebrow mt-6">Meridian · Business execution OS</p><h1 className="mt-2 font-display text-3xl font-semibold">{props.mode==="signup"?"Create your account":"Sign in to Meridian"}</h1><p className="mt-2 text-xs leading-5 text-muted">Use your Google account or your email and password.</p>{props.error&&<p role="alert" className="mt-4 rounded-lg bg-[#F8E9E1] p-3 text-xs text-[#843E2C]">{props.error}</p>}{props.message&&<p role="status" className="mt-4 rounded-lg bg-surface-soft p-3 text-xs text-ink">{props.message}</p>}<button type="button" disabled={props.busy} onClick={props.onGoogle} className="mt-5 flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-line bg-surface px-4 text-xs font-semibold hover:bg-surface-soft disabled:opacity-60"><span className="font-bold text-base">G</span>Continue with Google</button><div className="my-5 flex items-center gap-3"><div className="h-px flex-1 bg-line"/><span className="text-[10px] text-muted">OR CONTINUE WITH EMAIL</span><div className="h-px flex-1 bg-line"/></div><form onSubmit={props.onSubmit} className="space-y-3"><label className="block text-xs font-medium">Email address<input required type="email" autoComplete="email" value={props.email} onChange={e=>props.setEmail(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm"/></label><label className="block text-xs font-medium">Password<input required minLength={8} type="password" autoComplete={props.mode==="signup"?"new-password":"current-password"} value={props.password} onChange={e=>props.setPassword(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm"/></label><button disabled={props.busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{props.busy?<LoaderCircle className="animate-spin" size={15}/>:<CheckCircle2 size={15}/>} {props.mode==="signup"?"Create account":"Sign in with email"}</button></form>{props.mode==="signin"&&<button type="button" disabled={props.busy} onClick={props.onForgotPassword} className="mt-4 w-full text-xs text-muted underline underline-offset-4">Forgot password?</button>}<button onClick={()=>props.setMode(props.mode==="signup"?"signin":"signup")} className="mt-5 w-full text-xs text-muted underline underline-offset-4">{props.mode==="signup"?"Already registered? Sign in":"New to Meridian? Create an account"}</button><p className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-muted"><ShieldCheck size={13}/>Secured by Supabase Auth and database row-level security</p></div></div>;
}
function PasswordRecoveryScreen(props:{password:string;setPassword:(value:string)=>void;busy:boolean;error:string;onSubmit:(event:FormEvent)=>void}) {
  return <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10"><form onSubmit={props.onSubmit} className="panel w-full max-w-md p-8"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink font-display text-xl text-canvas">M</div><p className="eyebrow mt-6">Account recovery</p><h1 className="mt-2 font-display text-3xl font-semibold">Choose a new password</h1><p className="mt-2 text-xs leading-5 text-muted">Your reset link brought you back to Meridian. Set a new password to continue.</p>{props.error&&<p role="alert" className="mt-4 rounded-lg bg-[#F8E9E1] p-3 text-xs text-[#843E2C]">{props.error}</p>}<label className="mt-5 block text-xs font-medium">New password<input required minLength={8} type="password" autoComplete="new-password" value={props.password} onChange={e=>props.setPassword(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm"/></label><button disabled={props.busy} className="mt-4 min-h-11 w-full rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] disabled:opacity-60">{props.busy?"Updating…":"Update password"}</button></form></div>;
}
