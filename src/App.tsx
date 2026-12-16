import { useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness,
  Building2, CalendarClock, CheckCircle2, ChevronDown, CircleHelp, Command,
  CreditCard, FileText, Gauge, LayoutDashboard, LifeBuoy, Menu, Megaphone,
  PanelLeftClose, Search, Settings2, ShieldCheck, Sparkles, Users, Workflow,
  X, Wallet, Zap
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
  { title: "Demand", subtitle: "Attract the right customers", icon: Megaphone, detail: "Acquisition channels, campaigns and lead sources" },
  { title: "Revenue & customers", subtitle: "Turn interest into lasting relationships", icon: Users, detail: "Enquiries, opportunities, proposals and retention" },
  { title: "Operations", subtitle: "Deliver what your business promises", icon: BriefcaseBusiness, detail: "Projects, milestones, tasks and approvals" },
  { title: "Cash", subtitle: "Keep money moving and visible", icon: Wallet, detail: "Invoices, collections and payment status" },
  { title: "Intelligence", subtitle: "See the whole business clearly", icon: Activity, detail: "Performance, exceptions and next actions" }
];

function MeridianMark() {
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#272331] text-white shadow-sm">
      <svg viewBox="0 0 32 32" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
        <path d="M5 23V9.5L11.1 17l4.9-7.5 4.9 7.5L27 9.5V23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M5 26.5h22" stroke="#B9A5D5" strokeWidth="2" strokeLinecap="round"/>
      </svg>
    </div>
  );
}

function StatusPill({ children }: { children: string }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9E5EF] bg-[#FAF9FC] px-2.5 py-1 text-[11px] font-medium text-[#76658C]"><span className="h-1.5 w-1.5 rounded-full bg-[#A18ABF]" />{children}</span>;
}

function MetricCard({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: typeof Gauge }) {
  return (
    <div className="panel min-w-0 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-muted">{label}</p>
        <span className="rounded-lg bg-[#F7F6F9] p-2 text-[#82728F]"><Icon size={16} strokeWidth={1.8}/></span>
      </div>
      <p className="mt-5 font-display text-[27px] font-semibold tracking-[-0.04em] text-ink">{value}</p>
      <p className="mt-1 text-[11px] text-muted">{note}</p>
    </div>
  );
}

function EmptyPanel({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DEDCE4] bg-[#FCFCFD] px-6 py-8 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EEF7] text-accent"><Activity size={18}/></div>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[12px] leading-5 text-muted">{description}</p>
      <span className="mt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#948A9F]">Awaiting workspace data</span>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState<Section>("Overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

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

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-[72px] items-center gap-3 border-b border-line px-5">
        <MeridianMark />
        <div className="min-w-0">
          <div className="font-display text-[17px] font-bold tracking-[-0.045em] text-[#292632]">meridian</div>
          <div className="mt-[-2px] text-[9px] font-semibold uppercase tracking-[0.16em] text-[#9A95A2]">Business execution OS</div>
        </div>
        <button onClick={() => setMobileOpen(false)} className="ml-auto rounded-lg p-1.5 text-muted hover:bg-canvas lg:hidden" aria-label="Close navigation"><X size={17}/></button>
      </div>

      <div className="border-b border-line px-4 py-4">
        <button className="flex w-full items-center gap-3 rounded-xl border border-line p-2.5 text-left transition hover:bg-canvas">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EDF4] text-[#79658F]"><Building2 size={16}/></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-ink">Your workspace</p>
            <p className="mt-0.5 text-[10px] text-muted">Workspace setup pending</p>
          </div>
          <ChevronDown size={14} className="text-muted"/>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map(group => (
          <div key={group} className="mb-5">
            <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.16em] text-[#AAA6B0]">{group}</p>
            <div className="space-y-1">
              {navigation.filter(item => item.group === group).map(item => {
                const Icon = item.icon;
                const selected = active === item.label;
                return <button key={item.label} onClick={() => { setActive(item.label); setMobileOpen(false); }} className={`nav-item ${selected ? "nav-item-active" : ""}`}>
                  <Icon size={16} strokeWidth={selected ? 2 : 1.7}/>
                  <span>{item.label}</span>
                  {item.label === "Workflows" && <span className="ml-auto rounded-md bg-[#F4F2F6] px-1.5 py-0.5 text-[9px] text-[#82758F]">Soon</span>}
                </button>;
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <div className="rounded-xl bg-[#F8F7FA] p-3">
          <div className="flex items-center gap-2 text-[#78678D]"><ShieldCheck size={15}/><span className="text-[11px] font-semibold">Built on evidence</span></div>
          <p className="mt-1.5 text-[10px] leading-[1.55] text-muted">Business status will be based on connected records, not invented activity.</p>
        </div>
        <div className="mt-3 flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EDE8F3] text-[10px] font-bold text-[#705B8B]">M</div>
          <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-ink">Workspace owner</p><p className="text-[10px] text-muted">Account not connected</p></div>
          <CircleHelp size={15} className="text-[#A5A1AB]"/>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line lg:block">{sidebar}</aside>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-[#17151D]/25 lg:hidden" onClick={() => setMobileOpen(false)}><aside className="h-full w-[min(290px,86vw)] shadow-2xl" onClick={e => e.stopPropagation()}>{sidebar}</aside></div>}

      <div className="min-h-screen lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-muted hover:bg-canvas lg:hidden" aria-label="Open navigation"><Menu size={19}/></button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-muted"><span>Workspace</span><span className="text-[#C4C0C9]">/</span><span className="truncate text-ink">{active}</span></div>
              <p className="mt-0.5 hidden text-[10px] text-[#A09BA6] sm:block">Business execution, made clear.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={() => setSearchOpen(v => !v)} className="hidden h-9 items-center gap-2 rounded-lg border border-line px-3 text-[11px] text-muted hover:bg-canvas sm:flex"><Search size={14}/>Search<span className="ml-3 rounded border border-line px-1 py-0.5 text-[9px]">⌘ K</span></button>
            <button onClick={() => setSearchOpen(v => !v)} className="rounded-lg p-2 text-muted hover:bg-canvas sm:hidden" aria-label="Search"><Search size={17}/></button>
            <button className="relative rounded-lg p-2 text-muted hover:bg-canvas" aria-label="Notifications"><Bell size={17}/><span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#B79BCF]"/></button>
            <div className="hidden h-7 w-px bg-line sm:block"/>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E1ED] bg-[#F2EEF6] text-[11px] font-semibold text-[#725C89]">M</div>
          </div>
        </header>

        {searchOpen && <div className="border-b border-line bg-white px-4 py-3 sm:px-7"><div className="flex max-w-xl items-center gap-2 rounded-lg border border-line px-3 py-2"><Search size={15} className="text-muted"/><input autoFocus placeholder="Search workspace (available after setup)" className="w-full bg-transparent text-[12px] outline-none placeholder:text-[#AAA6B0]"/><button onClick={() => setSearchOpen(false)} className="text-muted"><X size={15}/></button></div></div>}

        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="eyebrow">Workspace overview</div>
              <h1 className="mt-2 font-display text-[26px] font-semibold tracking-[-0.045em] text-[#24222B] sm:text-[31px]">{active}</h1>
              <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">{pageDescriptions[active]}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusPill>Foundation preview</StatusPill>
              <span className="hidden text-[10px] text-[#A19DA6] sm:inline">No live business data connected</span>
            </div>
          </div>

          {active === "Overview" ? (
            <>
              <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Open opportunities" value="—" note="Connect or import records to begin" icon={Users}/>
                <MetricCard label="Follow-ups requiring attention" value="—" note="Calculated from recorded activity" icon={CalendarClock}/>
                <MetricCard label="Active delivery work" value="—" note="Based on project and task records" icon={BriefcaseBusiness}/>
                <MetricCard label="Outstanding receivables" value="—" note="Requires invoice/payment data" icon={CreditCard}/>
              </div>

              <div className="mt-8 flex items-center justify-between gap-3">
                <div><h2 className="text-[14px] font-semibold tracking-[-0.02em] text-ink">Your business engines</h2><p className="mt-1 text-[11px] text-muted">Five connected areas. One operating picture.</p></div>
                <span className="hidden text-[10px] text-[#A09BA6] sm:block">Setup has not started</span>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {engineCards.map((engine, index) => {
                  const Icon = engine.icon;
                  return <button key={engine.title} onClick={() => setActive(engine.title as Section)} className="panel group p-4 text-left transition hover:-translate-y-0.5 hover:border-[#D8D0E2] hover:shadow-md sm:p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F1F7] text-[#78638F]"><Icon size={17} strokeWidth={1.8}/></div>
                      <span className="rounded-full border border-[#ECEAF0] px-2 py-1 text-[9px] font-medium text-[#98939F]">Not connected</span>
                    </div>
                    <h3 className="mt-4 text-[13px] font-semibold text-ink">{engine.title}</h3>
                    <p className="mt-1 text-[11px] text-[#777583]">{engine.subtitle}</p>
                    <p className="mt-3 border-t border-[#F0EFF2] pt-3 text-[10px] leading-4 text-[#9995A0]">{engine.detail}</p>
                    <div className="mt-3 flex items-center gap-1 text-[10px] font-semibold text-[#806A99] opacity-0 transition group-hover:opacity-100">Open engine <ArrowUpRight size={12}/></div>
                  </button>;
                })}
              </div>

              <div className="mt-7 grid gap-3 xl:grid-cols-[1.35fr_0.65fr]">
                <div className="panel p-5">
                  <div className="flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-ink">Business activity</h2><p className="mt-1 text-[10px] text-muted">A shared timeline across your five engines</p></div><Activity size={16} className="text-[#9A8FA5]"/></div>
                  <div className="mt-5"><EmptyPanel title="Your activity will appear here" description="Once your workspace is connected, important events from acquisition, sales, delivery and cash will be recorded in one timeline."/></div>
                </div>
                <div className="panel p-5">
                  <div className="flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-ink">Execution health</h2><p className="mt-1 text-[10px] text-muted">Evidence-backed operational signals</p></div><ShieldCheck size={16} className="text-[#9A8FA5]"/></div>
                  <div className="mt-5"><EmptyPanel title="No signals yet" description="We will surface overdue actions and process gaps when real business records are available."/></div>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-7 grid gap-4 xl:grid-cols-[1fr_300px]">
              <div className="panel p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EEF7] text-[#79658F]"><Sparkles size={18}/></div>
                  <div><h2 className="text-[14px] font-semibold text-ink">{active} workspace</h2><p className="mt-1 text-[11px] text-muted">This area is part of the Meridian product blueprint.</p></div>
                </div>
                <div className="mt-6"><EmptyPanel title="This engine is not connected yet" description="The interface foundation is in place. Data models, permissions and working processes will be implemented before this engine is presented as operational."/></div>
              </div>
              <div className="panel h-fit p-5">
                <div className="flex items-center gap-2 text-[#78678D]"><BookOpen size={15}/><span className="text-[11px] font-semibold">Build status</span></div>
                <p className="mt-3 text-[12px] font-semibold text-ink">Foundation stage</p>
                <p className="mt-1 text-[11px] leading-5 text-muted">We are establishing the design system and secure shared platform before activating this engine.</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#F0EEF3]"><div className="h-full w-[12%] rounded-full bg-[#9A83B4]"/></div>
                <p className="mt-2 text-[9px] text-muted">Progress indicator is illustrative, not a measured completion metric.</p>
              </div>
            </div>
          )}

          <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-[#E9E7EC] pt-4 text-[10px] text-[#A19DA6] sm:flex-row">
            <span>Meridian · Business Execution OS</span>
            <span>Foundation preview · No customer data connected</span>
          </footer>
        </main>
      </div>
    </div>
  );
}