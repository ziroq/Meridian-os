import type { LucideIcon } from "lucide-react";
import { Activity } from "lucide-react";

type StatusPillProps = { children: string };

export function StatusPill({ children }: StatusPillProps) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9E5EF] bg-[#FAF9FC] px-2.5 py-1 text-[11px] font-medium text-[#76658C]">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#A18ABF]" />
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
        <span aria-hidden="true" className="rounded-lg bg-[#F7F6F9] p-2 text-[#82728F]">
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
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DEDCE4] bg-[#FCFCFD] px-6 py-8 text-center">
      <div aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EEF7] text-accent">
        <Activity size={18} />
      </div>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[12px] leading-5 text-muted">{description}</p>
      <span className="mt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#948A9F]">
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
        <h1 className="mt-2 font-display text-[26px] font-semibold tracking-[-0.045em] text-[#24222B] sm:text-[31px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">{description}</p>
      </div>
      {(status || supportingText) && (
        <div className="flex items-center gap-2">
          {status && <StatusPill>{status}</StatusPill>}
          {supportingText && <span className="hidden text-[10px] text-[#A19DA6] sm:inline">{supportingText}</span>}
        </div>
      )}
    </div>
  );
}
