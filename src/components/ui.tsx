import type { LucideIcon } from "lucide-react";
import { Activity, ShieldCheck } from "lucide-react";

type StatusPillProps = { children: string };

export function StatusPill({ children }: StatusPillProps) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6C0B8] bg-[#EAE6DE] px-2.5 py-1 text-[11px] font-medium text-[#A64B31]">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#C7603C]" />
      {children}
    </span>
  );
}

type MetricCardProps = {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
};

export function MetricCard({ label, value, note, icon: Icon }: MetricCardProps) {
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-label={label}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-muted">{label}</p>
        <span aria-hidden="true" className="rounded-lg bg-[#EAE5DD] p-2 text-[#A64B31]">
          <Icon size={16} strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-5 font-display text-[27px] font-semibold tracking-[-0.04em] text-ink" aria-label={value === "—" ? "No data available" : value}>
        {value}
      </p>
      <p className="mt-1 text-[11px] text-muted">{note}</p>
    </section>
  );
}

type EmptyPanelProps = { title: string; description: string };

export function EmptyPanel({ title, description }: EmptyPanelProps) {
  return (
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-[#C6C0B8] bg-[#EAE6DE] px-6 py-8 text-center">
      <div aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8C0A9] text-accent">
        <Activity size={18} />
      </div>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[12px] leading-5 text-muted">{description}</p>
      <span className="mt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#81746E]">
        Awaiting workspace data
      </span>
    </div>
  );
}

type PageHeaderProps = {
  eyebrow: string;
  title: string;
  description: string;
  status?: string;
  supportingText?: string;
};

export function PageHeader({ eyebrow, title, description, status, supportingText }: PageHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="mt-2 font-display text-[26px] font-semibold tracking-[-0.045em] text-[#403836] sm:text-[31px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">{description}</p>
      </div>
      {(status || supportingText) && (
        <div className="flex items-center gap-2">
          {status && <StatusPill>{status}</StatusPill>}
          {supportingText && <span className="hidden text-[10px] text-[#81746E] sm:inline">{supportingText}</span>}
        </div>
      )}
    </div>
  );
}

type SetupStep = { number: string; title: string; detail: string };

const setupSteps: SetupStep[] = [
  { number: "01", title: "Define your business", detail: "Organisation profile, services and team roles" },
  { number: "02", title: "Bring in customer records", detail: "Import enquiries, customers and open opportunities" },
  { number: "03", title: "Map delivery and cash", detail: "Set project stages, invoices and payment evidence" },
  { number: "04", title: "Connect your tools", detail: "Add approved email, calendar and payment integrations" }
];

export function WorkspaceSetup() {
  return (
    <section className="panel overflow-hidden" aria-labelledby="workspace-setup-title">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#F8C0A9] px-2.5 py-1 text-[10px] font-semibold text-[#A64B31]">Getting started</span>
            <span className="text-[10px] text-muted">Setup has not started</span>
          </div>
          <h2 id="workspace-setup-title" className="mt-3 font-display text-[19px] font-semibold tracking-[-0.035em] text-ink">Build your business workspace</h2>
          <p className="mt-2 max-w-lg text-[12px] leading-5 text-muted">Meridian needs a reliable operating record before it can identify bottlenecks or coordinate work. The setup sequence below is the foundation for your first complete agency workflow.</p>
          <div className="mt-5 flex items-center gap-2 text-[10px] font-medium text-[#756D67]">
            <ShieldCheck size={14} />
            <span>Your data and connected accounts will remain isolated to your organisation.</span>
          </div>
        </div>
        <div className="border-t border-line bg-[#EAE6DE] p-5 sm:p-6 lg:border-l lg:border-t-0">
          <ol className="space-y-4">
            {setupSteps.map(step => (
              <li key={step.number} className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C6C0B8] bg-[#EEEAE3] text-[10px] font-semibold text-[#A64B31]">{step.number}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-ink">{step.title}</p>
                  <p className="mt-0.5 text-[10px] leading-4 text-muted">{step.detail}</p>
                </div>
                <span className="mt-0.5 shrink-0 text-[9px] font-medium text-[#81746E]">Planned</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
