import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity, ArrowRight, ArrowUpRight, BarChart3, BriefcaseBusiness,
  Building2, CheckCircle2, ChevronDown, CircleHelp, FileText,
  LayoutDashboard, LoaderCircle, LockKeyhole, Menu, Plus, Settings2,
  ShieldCheck, Sparkles, Users, Wallet, Workflow, X, Zap
} from "lucide-react";
import App from "./App";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const navigation = [
  { label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  { label: "Demand", icon: ArrowUpRight, group: "Business engines" },
  { label: "Revenue & customers", icon: Users, group: "Business engines" },
  { label: "Operations", icon: BriefcaseBusiness, group: "Business engines" },
  { label: "Cash", icon: Wallet, group: "Business engines" },
  { label: "Intelligence", icon: BarChart3, group: "Business engines" },
  { label: "Workflows", icon: Workflow, group: "Control" },
  { label: "Integrations", icon: Zap, group: "Control" },
  { label: "Team", icon: Building2, group: "Control" },
  { label: "Reports", icon: FileText, group: "Control" },
  { label: "Settings", icon: Settings2, group: "Control" }
];

const pageCopy: Record<string, { eyebrow: string; title: string; description: string; actions: string[] }> = {
  Demand: {
    eyebrow: "Stage 6 · Demand engine",
    title: "Understand where every opportunity begins.",
    description: "Bring leads, channels, campaigns and follow-up into one traceable demand pipeline.",
    actions: ["Capture leads from forms and imports", "Keep the source attached to every lead", "Assign ownership and response reminders", "See which opportunities need attention"]
  },
  "Revenue & customers": {
    eyebrow: "Stage 7 · Revenue engine",
    title: "Keep every customer relationship connected.",
    description: "Follow the journey from first conversation to qualified opportunity, proposal and customer.",
    actions: ["One customer record across the business", "Track opportunities and pipeline stages", "Keep conversations and follow-ups together", "Understand conversion and retention"]
  },
  Operations: {
    eyebrow: "Stage 8 · Delivery engine",
    title: "Make every delivery commitment visible.",
    description: "Coordinate projects, people, milestones, tasks and delivery evidence after a sale.",
    actions: ["Create projects from repeatable templates", "Assign owners, tasks and deadlines", "Track milestones and approvals", "Spot delays and completed-but-unbilled work"]
  },
  Cash: {
    eyebrow: "Stage 9 · Cash engine",
    title: "Know what is owed, what is paid and what needs action.",
    description: "Keep invoices, payment records, due dates and collection work connected to the customer.",
    actions: ["Record invoices and verified payments", "Identify overdue and partially paid balances", "Prioritise collection follow-up", "Keep balances separate by currency"]
  },
  Intelligence: {
    eyebrow: "Stage 10 · Intelligence",
    title: "See what is happening across the business.",
    description: "Turn verified operating records into useful measures, exceptions and decisions.",
    actions: ["Monitor customer and revenue movement", "Separate invoiced, collected and outstanding cash", "Find stalled processes and exceptions", "Trace every metric back to its records"]
  },
  Workflows: {
    eyebrow: "Execution foundation",
    title: "Turn repeatable work into controlled processes.",
    description: "Coordinate approved steps, owners, triggers and outcomes without hiding what the system has done.",
    actions: ["Define workflow steps and conditions", "Require approval for consequential actions", "Track execution history and retries", "Verify outcomes before marking work complete"]
  },
  Integrations: {
    eyebrow: "Connected infrastructure",
    title: "Connect the tools your business already uses.",
    description: "Bring information together through explicit integrations while keeping control of business data.",
    actions: ["Connect supported business systems", "Import and validate existing records", "Monitor sync status and errors", "Keep credentials protected"]
  },
  Team: {
    eyebrow: "People and permissions",
    title: "Give the right people the right access.",
    description: "Organise your business workspace around owners, administrators and team members.",
    actions: ["Invite teammates to a workspace", "Assign roles and permissions", "Keep access scoped to an organisation", "Review important account activity"]
  },
  Reports: {
    eyebrow: "Business reporting",
    title: "Share a clear picture of business performance.",
    description: "Create evidence-backed reports from the records maintained in Meridian.",
    actions: ["Review demand and conversion", "Track delivery and operational health", "Understand receivables and collections", "Share useful summaries with your team"]
  },
  Settings: {
    eyebrow: "Workspace configuration",
    title: "Set Meridian up around your business.",
    description: "Manage the organisation profile, currency, preferences and connected services.",
    actions: ["Configure business details and currency", "Manage workspace preferences", "Review connected services", "Control account and security settings"]
  }
};

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#403836] font-display text-xl font-semibold text-[#F5F4F0]">M</div>
      {!compact && <div><div className="font-display text-[19px] font-semibold tracking-[-.045em] text-ink">Meridian OS</div><div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted">Business execution system</div></div>}
    </div>
  );
}

export default function Entry() {
  const [session, setSession] = useState<Session | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [initialMode, setInitialMode] = useState<"signup" | "signin">("signup");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (session) return <App />;

  return (
    <PublicExperience
      onStart={() => { setInitialMode("signup"); setAuthOpen(true); }}
      onSignIn={() => { setInitialMode("signin"); setAuthOpen(true); }}
      authOpen={authOpen}
      initialMode={initialMode}
      onClose={() => setAuthOpen(false)}
    />
  );
}

function PublicExperience({
  onStart, onSignIn, authOpen, initialMode, onClose
}: {
  onStart: () => void;
  onSignIn: () => void;
  authOpen: boolean;
  initialMode: "signup" | "signin";
  onClose: () => void;
}) {
  const [page, setPage] = useState("Overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const copy = pageCopy[page];

  const sidebar = (
    <div className="flex h-full flex-col bg-[#EEEAE3]">
      <div className="flex h-[76px] items-center justify-between border-b border-[#D8D1C8] px-5">
        <Logo />
        <button onClick={() => setMobileNav(false)} className="rounded-lg p-2 text-muted lg:hidden" aria-label="Close navigation"><X size={17}/></button>
      </div>
      <div className="border-b border-[#D8D1C8] px-4 py-4">
        <div className="flex items-center gap-2 rounded-xl border border-[#D8D1C8] bg-[#F5F4F0] p-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8C0A9] text-[#8F452F]"><Building2 size={16}/></div>
          <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-ink">Example workspace</p><p className="text-[10px] text-muted">Interactive preview</p></div>
          <ChevronDown size={14} className="text-muted"/>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {["Workspace", "Business engines", "Control"].map(group => (
          <div key={group} className="mb-5">
            <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.16em] text-muted">{group}</p>
            <div className="space-y-1">
              {navigation.filter(item => item.group === group).map(item => {
                const Icon = item.icon;
                return <button key={item.label} onClick={() => { setPage(item.label); setMobileNav(false); }} className={"nav-item " + (page === item.label ? "nav-item-active" : "")}><Icon size={16}/><span>{item.label}</span></button>;
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-[#D8D1C8] p-3">
        <div className="rounded-xl bg-[#F5F4F0] p-3"><div className="flex items-center gap-2 text-[#A64B31]"><ShieldCheck size={14}/><span className="text-[11px] font-semibold">Evidence first</span></div><p className="mt-1 text-[10px] leading-4 text-muted">Business figures are tied to records. This preview uses clearly labelled sample data.</p></div>
        <button onClick={onStart} className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#C7603C] px-3 text-xs font-semibold text-white hover:bg-[#A64B31]"><Plus size={14}/>Create your workspace</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#403836]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] border-r border-[#D8D1C8] lg:block">{sidebar}</aside>
      {mobileNav && <div className="fixed inset-0 z-40 bg-[#292321]/35 lg:hidden" onClick={() => setMobileNav(false)}><aside className="h-full w-[min(300px,88vw)] shadow-2xl" onClick={e => e.stopPropagation()}>{sidebar}</aside></div>}
      <div className="min-h-screen lg:pl-[252px]">
        <header className="sticky top-0 z-20 flex min-h-[68px] items-center justify-between gap-3 border-b border-[#D8D1C8] bg-[#F5F4F0]/95 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileNav(true)} className="rounded-lg p-2 lg:hidden" aria-label="Open navigation"><Menu size={18}/></button>
            <div className="min-w-0"><p className="truncate text-[10px] text-muted">Meridian OS / {page}</p><p className="hidden text-[10px] text-muted sm:block">Business execution, made clear.</p></div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#D8D1C8] px-3 py-1.5 text-[10px] text-muted md:inline-flex"><span className="h-1.5 w-1.5 rounded-full bg-[#C7603C]"/>Live product preview</span>
            <button onClick={onSignIn} className="rounded-lg px-3 py-2 text-xs font-semibold text-[#403836] hover:bg-[#EEEAE3]">Sign in</button>
            <button onClick={onStart} className="rounded-lg bg-[#C7603C] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#A64B31]">Get started</button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#A64B31]">Business execution system</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-.045em] sm:text-[34px]">{page === "Overview" ? "Your business, at a glance." : page}</h1><p className="mt-1 max-w-2xl text-xs leading-5 text-muted">{page === "Overview" ? "See how demand, customers, delivery and cash connect in one operating picture." : copy?.description}</p></div>
            <button onClick={() => setHelpOpen(v => !v)} className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#D8D1C8] bg-[#EEEAE3] px-3 py-2 text-[11px] font-medium text-ink hover:bg-white"><CircleHelp size={14}/>How Meridian works</button>
          </div>

          {helpOpen && <section className="mb-5 rounded-xl border border-[#E2B49F] bg-[#F8E9E1] p-4"><div className="flex items-start gap-3"><Sparkles size={17} className="mt-0.5 text-[#A64B31]"/><div><p className="text-xs font-semibold">One connected view of business execution</p><p className="mt-1 max-w-3xl text-xs leading-5 text-[#765247]">Meridian connects the path from finding a potential customer to winning the work, delivering it and collecting payment. Each section makes one part of that journey easier to see and manage. Create an account when you are ready to configure your own workspace.</p></div></div></section>}

          {page === "Overview" ? (
            <>
              <section className="relative overflow-hidden rounded-2xl bg-[#403836] px-5 py-7 text-[#F5F4F0] sm:px-8 sm:py-9">
                <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full border border-[#F8C0A9]/20"/><div className="absolute -right-1 -top-11 h-44 w-44 rounded-full border border-[#F8C0A9]/15"/>
                <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                  <div className="max-w-2xl"><p className="text-[9px] font-semibold uppercase tracking-[.2em] text-[#F8C0A9]">The customer-to-cash operating system</p><h2 className="mt-3 font-display text-3xl leading-tight tracking-[-.04em] sm:text-[42px]">From first contact to collected cash. One connected system.</h2><p className="mt-3 max-w-xl text-xs leading-6 text-[#E2DAD2]">Understand what is happening, see what needs attention and coordinate the next step across your business.</p></div>
                  <button onClick={onStart} className="relative inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F8C0A9] px-4 text-xs font-semibold text-[#403836] hover:bg-[#F4AE91]">Explore with your business <ArrowRight size={15}/></button>
                </div>
              </section>

              <div className="mt-3 flex items-center gap-2 text-[10px] text-muted"><span className="rounded-full bg-[#F8C0A9] px-2 py-1 font-semibold text-[#843E2C]">SAMPLE DATA</span>Illustrative figures in this preview — not live business results.</div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <PreviewMetric label="Customers" value="128" note="Example customer records" icon={<Users size={16}/>}/>
                <PreviewMetric label="Open opportunities" value="24" note="Across the example pipeline" icon={<ArrowUpRight size={16}/>}/>
                <PreviewMetric label="Active deliveries" value="9" note="Projects in progress" icon={<BriefcaseBusiness size={16}/>}/>
                <PreviewMetric label="Outstanding invoices" value="$18,450" note="Example unpaid balance" icon={<Wallet size={16}/>}/>
              </div>

              <div className="mt-5 grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
                <section className="rounded-xl border border-[#D8D1C8] bg-[#EEEAE3] p-5">
                  <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-semibold uppercase tracking-[.14em] text-muted">Demand → revenue</p><h2 className="mt-1 font-display text-xl font-semibold">Opportunity pipeline</h2></div><button onClick={() => setPage("Demand")} className="text-[11px] font-semibold text-[#A64B31]">View demand <ArrowRight className="ml-1 inline" size={13}/></button></div>
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {[["New leads","42"],["Qualified","18"],["Proposals","7"]].map(([label,value])=><div key={label} className="rounded-lg bg-[#F5F4F0] p-3"><p className="text-[10px] text-muted">{label}</p><p className="mt-2 font-display text-2xl font-semibold">{value}</p></div>)}
                  </div>
                  <div className="mt-4 space-y-3">{[["Inbound enquiry","New lead",72],["Qualified opportunity","In progress",54],["Proposal sent","Awaiting decision",31]].map(([label,status,width])=><div key={String(label)}><div className="mb-1.5 flex justify-between text-[10px]"><span className="font-medium">{label}</span><span className="text-muted">{status}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[#D8D1C8]"><div className="h-full rounded-full bg-[#C7603C]" style={{width:width+"%"}}/></div></div>)}</div>
                </section>
                <section className="rounded-xl border border-[#D8D1C8] bg-[#EEEAE3] p-5">
                  <div className="flex items-center justify-between"><div><p className="text-[9px] font-semibold uppercase tracking-[.14em] text-muted">Revenue → cash</p><h2 className="mt-1 font-display text-xl font-semibold">Collection attention</h2></div><Wallet size={17} className="text-[#A64B31]"/></div>
                  <div className="mt-5 rounded-lg bg-[#F5F4F0] p-4"><p className="text-[10px] text-muted">Example overdue balance</p><p className="mt-1 font-display text-3xl font-semibold">$6,200</p><p className="mt-1 text-[10px] text-muted">3 invoices need follow-up</p></div>
                  <div className="mt-3 space-y-3">{[["INV-1042","12 days overdue","$2,400"],["INV-1038","8 days overdue","$2,100"],["INV-1031","5 days overdue","$1,700"]].map(([id,due,amount])=><div key={id} className="flex items-center justify-between gap-3 border-b border-[#D8D1C8] pb-2 last:border-0"><div><p className="text-[11px] font-semibold">{id}</p><p className="mt-0.5 text-[10px] text-muted">{due}</p></div><p className="text-xs font-semibold">{amount}</p></div>)}</div>
                </section>
              </div>

              <section className="mt-5 rounded-xl border border-[#D8D1C8] bg-[#EEEAE3] p-5">
                <div className="flex items-center gap-2"><Activity size={15} className="text-[#A64B31]"/><h2 className="font-display text-lg font-semibold">One connected business journey</h2></div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{[["01","Demand","Capture and qualify"],["02","Revenue","Convert opportunities"],["03","Operations","Deliver the work"],["04","Cash","Collect and reconcile"],["05","Intelligence","See what needs action"]].map(([number,label,detail])=><div key={number} className="rounded-lg bg-[#F5F4F0] p-3"><p className="text-[9px] font-semibold text-[#A64B31]">{number}</p><p className="mt-2 text-xs font-semibold">{label}</p><p className="mt-1 text-[10px] text-muted">{detail}</p></div>)}</div>
              </section>
            </>
          ) : (
            <section className="rounded-xl border border-[#D8D1C8] bg-[#EEEAE3] p-5 sm:p-7">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8C0A9] text-[#8F452F]"><Sparkles size={18}/></div>
              <p className="mt-5 text-[9px] font-semibold uppercase tracking-[.16em] text-[#A64B31]">{copy?.eyebrow}</p>
              <h2 className="mt-2 max-w-2xl font-display text-2xl font-semibold tracking-[-.035em] sm:text-3xl">{copy?.title}</h2>
              <p className="mt-2 max-w-2xl text-xs leading-6 text-muted">{copy?.description}</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">{(copy?.actions ?? []).map(action=><div key={action} className="flex items-start gap-3 rounded-lg bg-[#F5F4F0] p-4"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#A64B31]"/><div><p className="text-xs font-medium">{action}</p><p className="mt-1 text-[10px] text-muted">Available in the connected workspace.</p></div></div>)}</div>
              <div className="mt-6 rounded-lg border border-[#D8D1C8] bg-[#F5F4F0] p-4"><p className="text-[11px] font-semibold">You are viewing the product preview</p><p className="mt-1 text-[11px] leading-5 text-muted">No business records are being created or changed here. Create your workspace to configure this area with your own data.</p><button onClick={onStart} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#C7603C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#A64B31]">Create your workspace <ArrowRight size={14}/></button></div>
            </section>
          )}

          <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-[#D8D1C8] pt-4 text-[10px] text-muted sm:flex-row"><span>Meridian OS · Business execution, made clear.</span><span>Public preview · No account required</span></footer>
        </main>
      </div>
      {authOpen && <AuthDialog initialMode={initialMode} onClose={onClose}/>}
    </div>
  );
}

function PreviewMetric({label,value,note,icon}:{label:string;value:string;note:string;icon:ReactNode}) {
  return <section className="rounded-xl border border-[#D8D1C8] bg-[#EEEAE3] p-4"><div className="flex items-start justify-between gap-2"><p className="text-xs text-muted">{label}</p><span className="rounded-lg bg-[#F8C0A9] p-2 text-[#8F452F]">{icon}</span></div><p className="mt-5 font-display text-2xl font-semibold">{value}</p><p className="mt-1 text-[10px] text-muted">{note}</p></section>;
}

function AuthDialog({initialMode,onClose}:{initialMode:"signup"|"signin";onClose:()=>void}) {
  const [mode,setMode] = useState<"signup"|"signin">(initialMode);
  const [name,setName] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");

  async function withBusy(action:()=>Promise<void>) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  async function submit(event:FormEvent) {
    event.preventDefault();
    const client = supabase;
    if (!client) { setError("Account access is temporarily unavailable. Please try again shortly."); return; }
    await withBusy(async()=>{
      if (mode==="signup") {
        if (name.trim().length<2) { setError("Enter your name to continue."); return; }
        const {data,error:authError}=await client.auth.signUp({
          email:email.trim(),
          password,
          options:{emailRedirectTo:window.location.origin,data:{full_name:name.trim()}}
        });
        if (authError) throw authError;
        if (data.session) setMessage("Your account is ready. Opening your workspace…");
        else { setMessage("Check your inbox for Meridian's confirmation email. After confirming, you'll return to your workspace."); setMode("signin"); }
      } else {
        const {error:authError}=await client.auth.signInWithPassword({email:email.trim(),password});
        if (authError) throw authError;
        setMessage("Signed in. Opening your workspace…");
      }
    });
  }

  async function googleSignIn() {
    const client = supabase;
    if (!client) { setError("Account access is temporarily unavailable. Please try again shortly."); return; }
    await withBusy(async()=>{
      const {error:authError}=await client.auth.signInWithOAuth({
        provider:"google",
        options:{redirectTo:window.location.origin}
      });
      if (authError) throw authError;
    });
  }

  async function resetPassword() {
    const client = supabase;
    if (!client) { setError("Account access is temporarily unavailable."); return; }
    if (!email.trim()) { setError("Enter your email address first."); return; }
    await withBusy(async()=>{
      const {error:authError}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin});
      if (authError) throw authError;
      setMessage("If an account exists for that address, a password recovery email will arrive shortly.");
    });
  }

  const friendlyError = error.toLowerCase().includes("rate limit") || error.toLowerCase().includes("too many requests")
    ? "Email requests are temporarily limited by the email provider. To avoid repeated attempts, use Continue with Google or try again later. Meridian will never ask you to keep resending the same email."
    : error;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#292321]/45 px-4 py-8 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <section role="dialog" aria-modal="true" aria-labelledby="meridian-auth-title" className="relative my-auto w-full max-w-md rounded-2xl border border-[#D8D1C8] bg-[#F5F4F0] p-6 shadow-2xl sm:p-8">
        <button onClick={onClose} aria-label="Close sign in" className="absolute right-4 top-4 rounded-lg p-2 text-muted hover:bg-[#EEEAE3]"><X size={17}/></button>
        <Logo/>
        <p className="mt-7 text-[9px] font-semibold uppercase tracking-[.16em] text-[#A64B31]">Your business workspace starts here</p>
        <h2 id="meridian-auth-title" className="mt-2 font-display text-2xl font-semibold tracking-[-.035em]">{mode==="signup"?"Create your Meridian account":"Welcome back"}</h2>
        <p className="mt-2 text-xs leading-5 text-muted">{mode==="signup"?"One connected workspace for your customers, operations and cash.":"Sign in to continue to your Meridian workspace."}</p>

        {friendlyError && <p role="alert" className="mt-4 rounded-lg border border-[#E2B49F] bg-[#F8E9E1] p-3 text-xs leading-5 text-[#843E2C]">{friendlyError}</p>}
        {message && <p role="status" className="mt-4 rounded-lg border border-[#D8D1C8] bg-[#EEEAE3] p-3 text-xs leading-5 text-ink">{message}</p>}

        <button type="button" onClick={googleSignIn} disabled={busy} className="mt-5 flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-[#C6C0B8] bg-white px-4 text-xs font-semibold text-[#403836] hover:bg-[#FAF9F6] disabled:opacity-60">
          <GoogleMark/>Continue with Google
        </button>
        <div className="my-4 flex items-center gap-3"><div className="h-px flex-1 bg-[#D8D1C8]"/><span className="text-[10px] text-muted">or continue with email</span><div className="h-px flex-1 bg-[#D8D1C8]"/></div>

        <form onSubmit={submit} className="space-y-3">
          {mode==="signup" && <label className="block text-xs font-medium">Your name<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Full name" className="mt-1.5 min-h-11 w-full rounded-lg border border-[#C6C0B8] bg-white px-3 text-sm outline-none focus:border-[#C7603C]"/></label>}
          <label className="block text-xs font-medium">Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" className="mt-1.5 min-h-11 w-full rounded-lg border border-[#C6C0B8] bg-white px-3 text-sm outline-none focus:border-[#C7603C]"/></label>
          <label className="block text-xs font-medium">Password<input required minLength={8} type="password" autoComplete={mode==="signup"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" className="mt-1.5 min-h-11 w-full rounded-lg border border-[#C6C0B8] bg-white px-3 text-sm outline-none focus:border-[#C7603C]"/></label>
          {mode==="signin" && <div className="text-right"><button type="button" onClick={resetPassword} disabled={busy} className="text-[11px] font-medium text-[#A64B31] underline underline-offset-4 disabled:opacity-50">Forgot password?</button></div>}
          <button disabled={busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C7603C] px-4 text-xs font-semibold text-white hover:bg-[#A64B31] disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={15}/>:<ArrowRight size={15}/>} {mode==="signup"?"Create account":"Sign in with email"}</button>
        </form>

        <button type="button" onClick={()=>{setMode(mode==="signup"?"signin":"signup");setError("");setMessage("");}} className="mt-5 w-full text-xs text-muted underline underline-offset-4">{mode==="signup"?"Already have an account? Sign in":"New to Meridian? Create an account"}</button>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-muted"><LockKeyhole size={12}/>Secure account access · Your business data stays private</p>
        {!isSupabaseConfigured && <p className="mt-3 text-center text-[10px] text-[#A64B31]">Account services are not connected in this deployment yet.</p>}
      </section>
    </div>
  );
}

function GoogleMark() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 32 15.5l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.3-.4-3.5Z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 32 15.5l5.7-5.7A20 20 0 0 0 6.3 14.7Z"/><path fill="#4CAF50" d="M24 44a20 20 0 0 0 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44Z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2A20 20 0 0 0 44 24c0-1.2-.1-2.3-.4-3.5Z"/></svg>;
}
