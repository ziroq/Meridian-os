import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity, ArrowUpRight, BriefcaseBusiness, Building2,
  CheckCircle2, ChevronDown, FileText, LayoutDashboard,
  LoaderCircle, LogOut, Menu, Moon, Plus, Settings2, ShieldCheck, Sun, Users,
  Wallet, Workflow, X
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import DemandWorkspace from "./components/DemandWorkspace";
import WorkflowsWorkspace from "./components/WorkflowsWorkspace";
import RevenueWorkspace from "./components/RevenueWorkspace";
import OverviewWorkspace from "./components/OverviewWorkspace";
import ClientConnectionWorkspace from "./components/ClientConnectionWorkspace";
import DeliveryWorkspace from "./components/DeliveryWorkspace";
import CashWorkspace from "./components/CashWorkspace";

type Workspace = { id: string; name: string; slug: string; default_currency: string; role: string };
type Lead = { id: string; full_name: string; email: string | null; phone: string | null; source: string | null; status: string; notes: string | null; created_at: string };

const nav = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Demand", icon: ArrowUpRight },
  { label: "Revenue & customers", icon: Users },
  { label: "Operations", icon: BriefcaseBusiness },
  { label: "Workflows", icon: Workflow },
  { label: "Cash", icon: Wallet },
  { label: "Intelligence", icon: Activity },
  { label: "Integrations", icon: Plus },
  { label: "Team", icon: Building2 },
  { label: "Reports", icon: FileText },
  { label: "Settings", icon: Settings2 }
];

const descriptions: Record<string, string> = {
  "Overview": "Tell Meridian what to do, see what needs you, and follow the money from first lead to cash.",
  "Demand": "Capture demand and preserve the source of every opportunity.",
  "Revenue & customers": "Turn qualified demand into deals, and check the forecast against cash collected.",
  "Operations": "Deliver won work: projects, milestones and what is due next.",
  "Workflows": "Automate follow-up from new leads, with approvals and a full run history.",
  "Cash": "See what is owed, record payments, and keep each client's payment history.",
  "Intelligence": "Surface exceptions from the records your team actually maintains.",
  "Integrations": "Connect external systems without surrendering control of your data.",
  "Team": "Manage workspace membership and access.",
  "Reports": "Connect a website to this workspace, and see how enquiries are being answered.",
  "Settings": "Configure your organisation and workspace."
};

function slugify(value: string) {
  const base = value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "workspace";
  return base + "-" + crypto.randomUUID().slice(0, 6);
}
function validateLeadInput(input: { fullName: string; email: string; phone: string; source: string; notes: string }): string | null {
  const fullName = input.fullName.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const source = input.source.trim();
  const notes = input.notes.trim();
  if (fullName.length < 2 || fullName.length > 160) return "Enter a lead name between 2 and 160 characters.";
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email))) return "Enter a valid email address (maximum 254 characters).";
  if (phone.length > 40) return "Phone number must be 40 characters or fewer.";
  if (source.length > 80) return "Lead source must be 80 characters or fewer.";
  if (notes.length > 4000) return "Notes must be 4,000 characters or fewer.";
  return null;
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred. Please try again.";
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dark, setDark] = useState(true);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [page, setPage] = useState("Overview");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [recordCounts, setRecordCounts] = useState<{lead_count:number} | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadSource, setLeadSource] = useState("website");
  const [leadNotes, setLeadNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const leadSubmitLockRef = useRef(false);
  const leadCaptureRequestIdRef = useRef(crypto.randomUUID());
  const dashboardRequestRef = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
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

  const loadLeads = useCallback(async () => {
    const requestId = ++dashboardRequestRef.current;
    if (!supabase || !workspace) { setLeads([]); setRecordCounts(null); setLoadingData(false); return; }
    setLoadingData(true);
    try {
      const [leadResult, countsResult] = await Promise.all([
        supabase.from("leads").select("id,full_name,email,phone,source,status,notes,created_at").eq("organization_id", workspace.id).order("created_at", { ascending: false }).limit(100),
        supabase.rpc("workspace_record_counts", { p_organization_id: workspace.id })
      ]);
      if (requestId !== dashboardRequestRef.current) return;
      if (leadResult.error) setError(`Leads: ${leadResult.error.message}`);
      setLeads(leadResult.error ? [] : ((leadResult.data ?? []) as Lead[]));
      setRecordCounts(countsResult.error ? null : (countsResult.data?.[0] ?? null));
    } catch (cause) {
      if (requestId === dashboardRequestRef.current) setError(errorMessage(cause));
    } finally {
      if (requestId === dashboardRequestRef.current) setLoadingData(false);
    }
  }, [workspace?.id]);

  useEffect(() => { void loadLeads(); }, [loadLeads]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setAuthBusy(true); setError(""); setMessage("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setAuthBusy(false);
    if (result.error) setError(result.error.message);
    else if (authMode === "signup" && !result.data.session) setMessage("Account created. Check your email to confirm it, then sign in.");
    else setMessage(authMode === "signup" ? "Account created." : "Signed in.");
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
    if (leadSubmitLockRef.current || !supabase || !workspace || !session) return;
    const validationError = validateLeadInput({
      fullName: leadName, email: leadEmail, phone: leadPhone, source: leadSource, notes: leadNotes
    });
    if (validationError) { setError(validationError); return; }
    leadSubmitLockRef.current = true;
    setSaving(true);
    setError("");
    try {
      const { error: insertError } = await supabase.from("leads").upsert({
        organization_id: workspace.id,
        capture_request_id: leadCaptureRequestIdRef.current,
        full_name: leadName.trim(),
        email: leadEmail.trim() || null,
        phone: leadPhone.trim() || null,
        source: leadSource.trim() || null,
        status: "new",
        notes: leadNotes.trim() || null,
        owner_user_id: session.user.id,
        created_by: session.user.id
      }, { onConflict: "organization_id,capture_request_id", ignoreDuplicates: true });
      if (insertError) {
        setError(insertError.message);
        return;
      }
      leadCaptureRequestIdRef.current = crypto.randomUUID();
      setLeadName(""); setLeadEmail(""); setLeadPhone(""); setLeadSource("website"); setLeadNotes("");
      setShowLeadForm(false);
      await loadLeads();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      leadSubmitLockRef.current = false;
      setSaving(false);
    }
  }

  async function signOut() { if (supabase) await supabase.auth.signOut(); }

  const activePage = page.toLowerCase();

  if (!isSupabaseConfigured) return <ConfigurationScreen />;
  if (!authReady) return <LoadingScreen label="Connecting securely to Meridian…" />;
  if (!session) return <AuthScreen mode={authMode} setMode={setAuthMode} email={email} setEmail={setEmail} password={password} setPassword={setPassword} busy={authBusy} error={error} message={message} onSubmit={submitAuth} />;

  const sidebar = (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-[72px] items-center gap-3 border-b border-line px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-[#FFF8F2] font-display text-xl">M</div>
        <div><div className="font-display text-[18px] font-semibold tracking-[-.04em]">meridian</div><div className="text-[9px] uppercase tracking-[.16em] text-muted">Business execution OS</div></div>
        <button className="ml-auto rounded-lg p-2 lg:hidden" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={16}/></button>
      </div>
      <div className="border-b border-line p-4">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas p-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent-strong"><Building2 size={16}/></div>
          <div className="min-w-0 flex-1"><select aria-label="Switch workspace" value={workspace?.id ?? ""} onChange={e=>setWorkspace(workspaces.find(item=>item.id===e.target.value) ?? null)} className="w-full truncate bg-transparent text-xs font-semibold outline-none">{workspaces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><p className="text-[10px] text-muted">{workspace ? workspace.role + " · " + workspace.default_currency : "Setup required"}</p></div>
          <ChevronDown size={14} className="text-muted"/>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.16em] text-muted">Workspace</p>
        <div className="space-y-1">{nav.map(item => { const Icon=item.icon; return <button key={item.label} onClick={() => {setPage(item.label);setMobileNav(false);}} className={"nav-item "+(activePage===item.label.toLowerCase()?"nav-item-active":"")}><Icon size={16}/><span>{item.label}</span></button>; })}</div>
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
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-muted sm:block">{session.user.email}</span>
            <button onClick={() => setDark(value => !value)} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} className="rounded-lg p-2 text-muted hover:bg-surface-soft hover:text-ink">{dark ? <Sun size={16}/> : <Moon size={16}/>}</button>
            <button onClick={signOut} aria-label="Sign out" className="rounded-lg p-2 text-muted hover:bg-surface-soft"><LogOut size={16}/></button>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9">
          {page !== "Overview" && <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="eyebrow">Business engine</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-.045em]">{page}</h1><p className="mt-1 text-xs text-muted">{descriptions[page]}</p></div>{workspace && <span className="text-[10px] text-muted">{workspace.name} · {workspace.default_currency}</span>}</div>}
          {error && <div role="alert" className="mt-5 rounded-xl border border-[#D8A18D] bg-danger-bg px-4 py-3 text-xs text-danger-ink">{error}<button className="ml-3 underline" onClick={()=>setError("")}>Dismiss</button></div>}
          {!workspace ? (
            <section className="panel mt-7 max-w-2xl p-6"><p className="eyebrow">First-time setup</p><h2 className="mt-2 font-display text-2xl font-semibold">Create your business workspace</h2><p className="mt-2 text-xs leading-5 text-muted">Your organisation is the security boundary for customers, invoices, team records and workflows.</p><form onSubmit={createWorkspace} className="mt-5 flex flex-col gap-3 sm:flex-row"><input required minLength={2} maxLength={120} value={workspaceName} onChange={e=>setWorkspaceName(e.target.value)} placeholder="Business or organisation name" className="min-h-11 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm outline-none focus:border-accent"/><button disabled={loadingWorkspace} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{loadingWorkspace?<LoaderCircle className="animate-spin" size={15}/>:<Plus size={15}/>}Create workspace</button></form></section>
          ) : page==="Overview" ? (<OverviewWorkspace client={supabase!} workspace={workspace} session={session} onNavigate={setPage} />) : page==="Demand" ? (<DemandWorkspace client={supabase!} workspace={workspace} session={session} />) : page==="Workflows" ? (<WorkflowsWorkspace client={supabase!} workspace={workspace} session={session} />) : page==="Revenue & customers" ? (<RevenueWorkspace client={supabase!} workspace={workspace} session={session} />) : page==="Reports" ? (<ClientConnectionWorkspace client={supabase!} workspace={workspace} session={session} />) : page==="Operations" ? (<DeliveryWorkspace client={supabase!} workspace={workspace} session={session} />) : page==="Cash" ? (<CashWorkspace client={supabase!} workspace={workspace} session={session} />) : (
            <section data-testid="meridian-unhandled-page" data-page={activePage} className="panel mt-7 p-6"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-strong"><Activity size={18}/></div><h2 className="mt-4 font-display text-xl font-semibold">Page unavailable</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-muted">Meridian could not match this navigation item to an implemented page. This is a routing issue, not a workflow feature-status message.</p><div className="mt-5 rounded-xl border border-line bg-surface-soft p-4"><p className="text-[11px] font-semibold">Route diagnostics</p><p className="mt-1 text-[11px] text-muted">Received page: {JSON.stringify(page)}</p><p className="mt-1 text-[11px] text-muted">Normalized route: {JSON.stringify(activePage)}</p></div></section>
          )}
          <footer className="mt-10 flex justify-between border-t border-line pt-4 text-[10px] text-muted"><span>Meridian · Business Execution OS</span><span>{loadingData?"Syncing records…":"Connected workspace"}</span></footer>
        </main>
      </div>
    </div>
  );
}

function ConfigurationScreen() {
  return <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10"><div className="panel w-full max-w-lg p-7"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink font-display text-xl text-canvas">M</div><p className="eyebrow mt-6">Meridian setup</p><h1 className="mt-2 font-display text-3xl font-semibold">Connect your workspace.</h1><p className="mt-3 text-xs leading-6 text-muted">The application is built, but this deployment has not been given its public Supabase connection settings. Add these two environment variables in your local <code>.env</code> file and Cloudflare Pages project settings for both Production and Preview, then redeploy.</p><div className="mt-5 rounded-xl bg-surface-soft p-4 font-mono text-xs leading-7"><p>VITE_SUPABASE_URL=…</p><p>VITE_SUPABASE_PUBLISHABLE_KEY=…</p></div><p className="mt-4 text-[11px] text-muted">Use the publishable key only. Never place a service-role or secret key in a browser environment variable.</p></div></div>;
}
function LoadingScreen({label}:{label:string}) { return <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted"><LoaderCircle className="mr-3 animate-spin" size={18}/>{label}</div>; }
function AuthScreen(props:{mode:"signin"|"signup";setMode:(mode:"signin"|"signup")=>void;email:string;setEmail:(value:string)=>void;password:string;setPassword:(value:string)=>void;busy:boolean;error:string;message:string;onSubmit:(event:FormEvent)=>void}) {
  return <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10"><div className="panel w-full max-w-md p-7 sm:p-8"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent font-display text-xl text-[#FFF8F2]">M</div><p className="eyebrow mt-6">Meridian · Business execution OS</p><h1 className="mt-2 font-display text-3xl font-semibold">{props.mode==="signup"?"Create your account":"Welcome back"}</h1><p className="mt-2 text-xs leading-5 text-muted">One secure identity for your business workspaces.</p>{props.error&&<p role="alert" className="mt-4 rounded-lg bg-danger-bg p-3 text-xs text-danger-ink">{props.error}</p>}{props.message&&<p role="status" className="mt-4 rounded-lg bg-surface-soft p-3 text-xs text-ink">{props.message}</p>}<form onSubmit={props.onSubmit} className="mt-5 space-y-3"><label className="block text-xs font-medium">Email address<input required type="email" autoComplete="email" value={props.email} onChange={e=>props.setEmail(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm"/></label><label className="block text-xs font-medium">Password<input required minLength={8} type="password" autoComplete={props.mode==="signup"?"new-password":"current-password"} value={props.password} onChange={e=>props.setPassword(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm"/></label><button disabled={props.busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong disabled:opacity-60">{props.busy?<LoaderCircle className="animate-spin" size={15}/>:<CheckCircle2 size={15}/>} {props.mode==="signup"?"Create account":"Sign in"}</button></form><button onClick={()=>props.setMode(props.mode==="signup"?"signin":"signup")} className="mt-5 w-full text-xs text-muted underline underline-offset-4">{props.mode==="signup"?"Already registered? Sign in":"Need an account? Create one"}</button><p className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-muted"><ShieldCheck size={13}/>Secured by Supabase Auth and database row-level security</p></div></div>;
}
