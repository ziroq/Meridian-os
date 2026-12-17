import { useEffect, useRef, useState } from "react";
import { EmptyPanel, MetricCard, PageHeader, WorkspaceSetup } from "./components/ui";
import {
  Activity, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness,
  Building2, CalendarClock, ChevronDown, CircleHelp, CreditCard, FileText, Gauge,
  LayoutDashboard, Menu, Megaphone, Search, Settings2, ShieldCheck, Sparkles,
  Users, Workflow, X, Wallet, Zap
} from "lucide-react";

type Section = "Overview" | "Demand" | "Revenue & customers" | "Operations" | "Cash" | "Intelligence" | "Workflows" | "Integrations" | "Team" | "Reports" | "Settings";

const navigation: { label: Section; icon: typeof Gauge; group: string }[] = [
  { label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  { label: "Demand", icon: Megaphone, group: "Engines" },
  { label: "Revenue & customers", icon: Users, group: "Engines" },
  { label: "Operations", icon: BriefcaseBusiness, group: "Engines" },
  { label: "Cash", icon: Wallet, group: "Engines" },
  { label: "Intelligence", icon: Activity, group: "Engines" },
  { label: "Workflows", icon: Workflow, group: "Manage" },
  { label: "Integrations", icon: Zap, group: "Manage" },
  { label: "Team", icon: Building2, group: "Manage" },
  { label: "Reports", icon: FileText, group: "Manage" },
  { label: "Settings", icon: Settings2, group: "Manage" }
];

const engineCards = [
  { title: "Demand", subtitle: "Attract the right customers", icon: Megaphone, detail: "Acquisition channels, campaigns and lead sources", scope: ["Channel and campaign performance", "Lead capture and source attribution", "Content, outbound and referral activity"], records: ["Campaign and channel records", "Lead source and capture history", "Spend and conversion evidence"] },
  { title: "Revenue & customers", subtitle: "Turn interest into lasting relationships", icon: Users, detail: "Enquiries, opportunities, proposals and retention", scope: ["Unified enquiry and customer records", "Qualification, pipeline and proposal tracking", "Follow-up, onboarding and retention"], records: ["Contacts and company identity", "Conversation and opportunity history", "Proposals, next actions and lifecycle status"] },
  { title: "Operations", subtitle: "Deliver what your business promises", icon: BriefcaseBusiness, detail: "Projects, milestones, tasks and approvals", scope: ["Project templates and task assignment", "Milestones, deadlines and workload", "Deliverable QA, approval and completion evidence"], records: ["Projects and service templates", "Tasks, owners and due dates", "Deliverables, approvals and change history"] },
  { title: "Cash", subtitle: "Keep money moving and visible", icon: Wallet, detail: "Invoices, collections and payment status", scope: ["Quotes, invoices and payment status", "Receivables, reminders and collections", "Reconciliation and cash visibility"], records: ["Invoice and due-date records", "Verified provider payment events", "Payout and reconciliation evidence"] },
  { title: "Intelligence", subtitle: "See the whole business clearly", icon: Activity, detail: "Performance, exceptions and next actions", scope: ["Cross-engine performance reporting", "Overdue work and process exception detection", "Prioritised actions with supporting evidence"], records: ["Events from all five engines", "Source-linked measures and audit history", "Explicit assumptions for any forecast"] }
];

function MeridianMark() {
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#403836] text-white shadow-sm">
      <svg viewBox="0 0 32 32" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
        <path d="M5 23V9.5L11.1 17l4.9-7.5 4.9 7.5L27 9.5V23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M5 26.5h22" stroke="#E9A98F" strokeWidth="2" strokeLinecap="round"/>
      </svg>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState<Section>("Overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const dialog = mobileDialogRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    const focusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );

    document.body.style.overflow = "hidden";
    focusable()[0]?.focus();

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", trapFocus);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", trapFocus);
      menuButtonRef.current?.focus();
    };
  }, [mobileOpen]);

  const pageDescriptions: Record<Section, string> = {
    "Overview": "A clear view of the work moving your business forward.",
    "Demand": "Understand where demand comes from and what turns attention into opportunity.",
    "Revenue & customers": "Manage enquiries, opportunities and the relationships behind revenue.",
    "Operations": "Coordinate projects, responsibilities and delivery from one place.",
    "Cash": "Understand invoices, collections and the movement of business cash.",
    "Intelligence": "Connect business signals and identify what needs attention.",
    "Workflows": "Coordinate repeatable processes across all five business engines.",
    "Integrations": "Connect the tools your business already relies on.",
    "Team": "Manage the people and permissions behind your workspace.",
    "Reports": "Review performance using connected, traceable business data.",
    "Settings": "Configure your organisation and workspace preferences."
  };

  const groups = ["Workspace", "Engines", "Manage"];
  const selectedEngine = engineCards.find(engine => engine.title === active);

  const sidebar = (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-[72px] items-center gap-3 border-b border-line px-5">
        <MeridianMark />
        <div className="min-w-0">
          <div className="font-display text-[17px] font-bold tracking-[-0.045em] text-[#403836]">meridian</div>
          <div className="mt-[-2px] text-[9px] font-semibold uppercase tracking-[0.16em] text-[#81746E]">Business execution OS</div>
        </div>
        <button onClick={() => setMobileOpen(false)} className="ml-auto rounded-lg p-1.5 text-muted hover:bg-canvas lg:hidden" aria-label="Close navigation"><X size={17}/></button>
      </div>

      <div className="border-b border-line px-4 py-4">
        <button disabled className="flex w-full cursor-default items-center gap-3 rounded-xl border border-line p-2.5 text-left opacity-90">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8C0A9] text-[#A64B31]"><Building2 size={16}/></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-ink">Your workspace</p>
            <p className="mt-0.5 text-[10px] text-muted">Workspace setup pending</p>
          </div>
          <ChevronDown size={14} className="text-muted"/>
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map(group => (
          <div key={group} className="mb-5">
            <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.16em] text-[#81746E]">{group}</p>
            <div className="space-y-1">
              {navigation.filter(item => item.group === group).map(item => {
                const Icon = item.icon;
                const selected = active === item.label;
                return <button key={item.label} onClick={() => { setActive(item.label); setMobileOpen(false); }} aria-current={selected ? "page" : undefined} className={`nav-item ${selected ? "nav-item-active" : ""}`}>
                  <Icon size={16} strokeWidth={selected ? 2 : 1.7}/>
                  <span>{item.label}</span>
                  {item.label === "Workflows" && <span className="ml-auto rounded-md bg-[#F8C0A9] px-1.5 py-0.5 text-[9px] text-[#A64B31]">Soon</span>}
                </button>;
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <div className="rounded-xl bg-[#EAE5DD] p-3">
          <div className="flex items-center gap-2 text-[#A64B31]"><ShieldCheck size={15}/><span className="text-[11px] font-semibold">Built on evidence</span></div>
          <p className="mt-1.5 text-[10px] leading-[1.55] text-muted">Business status will be based on connected records, not invented activity.</p>
        </div>
        <div className="mt-3 flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E9D8CE] text-[10px] font-bold text-[#6B4437]">M</div>
          <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-ink">Workspace owner</p><p className="text-[10px] text-muted">Account not connected</p></div>
          <CircleHelp size={15} className="text-[#81746E]"/>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line lg:block">{sidebar}</aside>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-[#17151D]/25 lg:hidden" role="presentation" onClick={() => setMobileOpen(false)}><aside ref={mobileDialogRef} id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Mobile navigation" className="h-full w-[min(290px,86vw)] shadow-2xl" onClick={e => e.stopPropagation()}>{sidebar}</aside></div>}

      <div className="min-h-screen lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button ref={menuButtonRef} onClick={() => setMobileOpen(true)} aria-expanded={mobileOpen} aria-controls="mobile-navigation" className="rounded-lg p-2 text-muted hover:bg-canvas lg:hidden" aria-label="Open navigation"><Menu size={19}/></button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-muted"><span>Workspace</span><span className="text-[#C6C0B8]">/</span><span className="truncate text-ink">{active}</span></div>
              <p className="mt-0.5 hidden text-[10px] text-[#81746E] sm:block">Business execution, made clear.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={() => setSearchOpen(v => !v)} aria-expanded={searchOpen} className="hidden h-9 items-center gap-2 rounded-lg border border-line px-3 text-[11px] text-muted hover:bg-canvas sm:flex"><Search size={14}/>Search<span className="ml-3 rounded border border-line px-1 py-0.5 text-[9px]">⌘ K</span></button>
            <button onClick={() => setSearchOpen(v => !v)} aria-expanded={searchOpen} className="rounded-lg p-2 text-muted hover:bg-canvas sm:hidden" aria-label="Search"><Search size={17}/></button>
            <button disabled className="relative cursor-default rounded-lg p-2 text-muted opacity-60" aria-label="Notifications unavailable until workspace setup"><Bell size={17}/><span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#C7603C]"/></button>
            <div className="hidden h-7 w-px bg-line sm:block"/>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D9C9C0] bg-[#E9D8CE] text-[11px] font-semibold text-[#6B4437]">M</div>
          </div>
        </header>

        {searchOpen && <div className="border-b border-line bg-surface px-4 py-3 sm:px-7"><div className="flex max-w-xl items-center gap-2 rounded-lg border border-line px-3 py-2"><Search size={15} className="text-muted"/><input autoFocus placeholder="Search workspace (available after setup)" className="w-full bg-transparent text-[12px] outline-none placeholder:text-[#81746E]"/><button onClick={() => setSearchOpen(false)} className="text-muted"><X size={15}/></button></div></div>}

        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9">
          <PageHeader
            eyebrow={active === "Overview" ? "Workspace overview" : "Business engine"}
            title={active}
            description={pageDescriptions[active]}
            status="Foundation preview"
            supportingText="No live business data connected"
          />

          {active === "Overview" ? (
            <>
              <section className="relative mt-7 overflow-hidden rounded-2xl bg-[#403836] px-5 py-6 text-[#F5F4F0] shadow-[0_16px_42px_rgba(64,56,54,0.14)] sm:px-7 sm:py-8">
                <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border border-[#F8C0A9]/20"/>
                <div className="pointer-events-none absolute -right-2 -top-8 h-48 w-48 rounded-full border border-[#F8C0A9]/15"/>
                <div className="relative max-w-3xl">
                  <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#F8C0A9]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C7603C]"/>
                    Meridian operating system
                  </div>
                  <h2 className="mt-4 max-w-2xl font-display text-[27px] font-medium leading-[1.12] tracking-[-0.04em] sm:text-[36px]">
                    Keep every customer moving from first contact to collected cash.
                  </h2>
                  <p className="mt-3 max-w-xl text-[12px] leading-6 text-[#E2DAD2] sm:text-[13px]">
                    One connected operating picture for demand, conversion, delivery and collections. Meridian makes stalled work visible and coordinates the next authorised action.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button onClick={() => setActive("Settings")} className="inline-flex items-center gap-2 rounded-lg bg-[#C7603C] px-4 py-2.5 text-[11px] font-semibold text-[#FFF8F2] transition hover:bg-[#A64B31]">
                      Configure workspace <ArrowUpRight size={14}/>
                    </button>
                    <span className="text-[10px] text-[#D4C8BE]">Foundation preview · No live business data connected</span>
                  </div>
                </div>
              </section>

              <div className="mt-5">
                <WorkspaceSetup />
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Open opportunities" value="—" note="Requires connected customer records" icon={Users}/>
                <MetricCard label="Follow-ups due" value="—" note="Based on recorded next actions" icon={CalendarClock}/>
                <MetricCard label="Delivery at risk" value="—" note="Requires milestones and task data" icon={BriefcaseBusiness}/>
                <MetricCard label="Cash outstanding" value="—" note="Requires invoice and payment evidence" icon={CreditCard}/>
              </div>

              <section className="mt-8">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                  <div>
                    <p className="eyebrow">One connected journey</p>
                    <h2 className="mt-1 font-display text-[21px] font-semibold tracking-[-0.035em] text-ink">The customer-to-cash system</h2>
                    <p className="mt-1 text-[11px] text-muted">Each engine shares the same customer, activity and outcome records.</p>
                  </div>
                  <span className="text-[10px] font-medium text-muted">5 connected engines · setup pending</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  {engineCards.map((engine, index) => {
                    const Icon = engine.icon;
                    const stages = ["Attract", "Convert", "Deliver", "Collect", "Improve"];
                    return (
                      <button key={engine.title} onClick={() => setActive(engine.title as Section)} className="panel group relative min-w-0 p-4 text-left transition hover:-translate-y-0.5 hover:border-[#DDA58F] hover:shadow-md">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold tracking-[0.12em] text-accent">0{index + 1}</span>
                          <span className="rounded-full bg-[#EAE5DD] px-2 py-1 text-[9px] font-medium text-muted">Not connected</span>
                        </div>
                        <div className="mt-4 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F8C0A9]/45 text-accent-strong">
                          <Icon size={17} strokeWidth={1.8}/>
                        </div>
                        <p className="mt-3 text-[12px] font-semibold text-ink">{engine.title}</p>
                        <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-accent-strong">{stages[index]}</p>
                        <p className="mt-2 min-h-[42px] text-[10px] leading-[1.55] text-muted">{engine.detail}</p>
                        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[10px] font-semibold text-accent-strong">
                          Explore engine <ArrowUpRight size={12} className="transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5"/>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="mt-7 grid gap-3 xl:grid-cols-[1.15fr_0.85fr]">
                <section className="panel p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow">Revenue protection</p>
                      <h2 className="mt-1 font-display text-[19px] font-semibold tracking-[-0.03em] text-ink">Where business value gets stuck</h2>
                      <p className="mt-1 text-[11px] leading-5 text-muted">These are the failure points Meridian is designed to detect across the customer-to-cash journey.</p>
                    </div>
                    <div className="rounded-xl bg-[#F8C0A9]/45 p-2.5 text-accent-strong"><ShieldCheck size={17}/></div>
                  </div>
                  <div className="mt-5 divide-y divide-line">
                    {[
                      ["Unanswered enquiries", "A new customer request has no recorded response or assigned owner.", "Demand → Revenue"],
                      ["Stalled opportunities", "A proposal or active opportunity has no clear next action.", "Revenue"],
                      ["Delivery slippage", "A commitment is overdue, unassigned or waiting for approval.", "Operations"],
                      ["Completed but unbilled work", "Approved delivery has no linked invoice record.", "Operations → Cash"],
                      ["Uncollected receivables", "An invoice is overdue or payment has not been verified.", "Cash"]
                    ].map(([title, detail, stage]) => (
                      <div key={title} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-ink">{title}</p>
                          <p className="mt-1 max-w-xl text-[10px] leading-5 text-muted">{detail}</p>
                        </div>
                        <span className="shrink-0 self-start rounded-md bg-[#EAE5DD] px-2 py-1 text-[9px] font-medium text-[#756D67]">{stage}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 rounded-lg border border-dashed border-line bg-[#EAE5DD]/65 px-3 py-2.5">
                    <p className="text-[10px] leading-5 text-muted"><strong className="font-semibold text-ink">Monitoring is not active yet.</strong> Meridian will only raise an issue when connected records provide evidence. No sample business activity or revenue figures are being presented as real.</p>
                  </div>
                </section>

                <section className="panel p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow">Execution control</p>
                      <h2 className="mt-1 font-display text-[19px] font-semibold tracking-[-0.03em] text-ink">Next actions</h2>
                      <p className="mt-1 text-[11px] leading-5 text-muted">A prioritised queue for the work that keeps customer commitments moving.</p>
                    </div>
                    <div className="rounded-xl bg-[#F8C0A9]/45 p-2.5 text-accent-strong"><Zap size={17}/></div>
                  </div>
                  <div className="mt-5 rounded-xl border border-dashed border-line bg-[#EAE5DD]/55 px-4 py-7 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8C0A9]/45 text-accent-strong"><Activity size={18}/></div>
                    <h3 className="mt-3 text-[12px] font-semibold text-ink">Your execution queue is waiting for data</h3>
                    <p className="mx-auto mt-1 max-w-xs text-[10px] leading-5 text-muted">Once records are connected, Meridian can surface the next action, its owner, deadline, evidence and approval requirement.</p>
                    <button onClick={() => setActive("Settings")} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[10px] font-semibold text-ink transition hover:border-accent hover:text-accent-strong">
                      Continue workspace setup <ArrowUpRight size={12}/>
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-[#EAE5DD] p-3">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Automation</p>
                      <p className="mt-1 text-[11px] font-semibold text-ink">Approval-first</p>
                    </div>
                    <div className="rounded-lg bg-[#EAE5DD] p-3">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Evidence</p>
                      <p className="mt-1 text-[11px] font-semibold text-ink">Source-linked</p>
                    </div>
                  </div>
                </section>
              </div>

              <div className="mt-7 grid gap-3 xl:grid-cols-2">
                <div className="panel p-5">
                  <div className="flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-ink">Business activity</h2><p className="mt-1 text-[10px] text-muted">One shared timeline across all five engines</p></div><Activity size={16} className="text-accent"/></div>
                  <div className="mt-4"><EmptyPanel title="No activity recorded" description="Connected acquisition, sales, delivery and cash events will appear here with their source and timestamp."/></div>
                </div>
                <div className="panel p-5">
                  <div className="flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-ink">Business health</h2><p className="mt-1 text-[10px] text-muted">Evidence-backed operational signals</p></div><ShieldCheck size={16} className="text-accent"/></div>
                  <div className="mt-4"><EmptyPanel title="No health assessment yet" description="Meridian will assess follow-up coverage, delivery reliability and collection visibility after business records are connected."/></div>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-7 grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div className="space-y-4">
                <section className="panel p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8C0A9] text-[#A64B31]"><Sparkles size={18}/></div>
                    <div><h2 className="text-[14px] font-semibold text-ink">{active} engine blueprint</h2><p className="mt-1 text-[11px] leading-5 text-muted">{selectedEngine ? selectedEngine.detail : "This workspace area is part of the Meridian platform foundation."} These capabilities are planned, not live features.</p></div>
                  </div>
                  {selectedEngine ? (
                    <div className="mt-6">
                      <h3 className="text-[11px] font-semibold text-ink">Planned capabilities</h3>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {selectedEngine.scope.map((item, index) => <div key={item} className="flex items-start gap-2.5 rounded-lg border border-[#C6C0B8] bg-[#EAE6DE] p-3"><span className="mt-0.5 text-[10px] font-semibold text-[#A64B31]">0{index + 1}</span><span className="text-[11px] leading-5 text-[#403836]">{item}</span></div>)}
                      </div>
                      <h3 className="mt-6 text-[11px] font-semibold text-ink">Required business records</h3>
                      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                        {selectedEngine.records.map(item => <li key={item} className="flex items-start gap-2 text-[11px] leading-5 text-muted"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C7603C]"/>{item}</li>)}
                      </ul>
                    </div>
                  ) : (
                    <div className="mt-6"><EmptyPanel title="Platform capability not connected" description="This area will become operational after its permissions, connected services and underlying workflows are implemented and tested."/></div>
                  )}
                </section>
                <section className="panel p-5">
                  <h3 className="text-[12px] font-semibold text-ink">What this engine must prove</h3>
                  <p className="mt-2 text-[11px] leading-5 text-muted">Every displayed status must trace back to a source record or verified external event. Recommendations must identify their evidence, and consequential actions must require the appropriate permission and approval.</p>
                </section>
              </div>
              <div className="panel h-fit p-5">
                <div className="flex items-center gap-2 text-[#A64B31]"><BookOpen size={15}/><span className="text-[11px] font-semibold">Build status</span></div>
                <p className="mt-3 text-[12px] font-semibold text-ink">Not active yet</p>
                <p className="mt-1 text-[11px] leading-5 text-muted">This engine will be activated after its data model, tenant permissions, core workflow and failure handling are implemented and tested.</p>
                <div className="mt-4 rounded-lg border border-[#C6C0B8] bg-[#EAE6DE] px-3 py-2.5">
                  <p className="text-[10px] font-semibold text-[#A64B31]">Release requirement</p>
                  <p className="mt-1 text-[10px] leading-4 text-muted">Working process · verified data · access controls · automated tests</p>
                </div>
              </div>
            </div>
          )}

          <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-[#C6C0B8] pt-4 text-[10px] text-[#81746E] sm:flex-row">
            <span>Meridian · Business Execution OS</span>
            <span>Foundation preview · No customer data connected</span>
          </footer>
        </main>
      </div>
    </div>
  );
}