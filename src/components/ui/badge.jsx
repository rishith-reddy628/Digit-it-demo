import { cn } from "@/utils/cn";

const TONES = {
  neutral: "border-slate-200 bg-slate-50 text-slate-700",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  rose: "border-rose-200 bg-rose-50 text-rose-700",
  indigo: "border-indigo-200 bg-indigo-50 text-indigo-700",
};

const STATUS_MAP = {
  active: { tone: "emerald", label: "Active", dot: "bg-emerald-500" },
  draft: { tone: "amber", label: "Draft", dot: "bg-amber-500" },
  suspended: { tone: "rose", label: "Suspended", dot: "bg-rose-500" },
  withdrawn: { tone: "rose", label: "Withdrawn", dot: "bg-rose-500" },
  archived: { tone: "neutral", label: "Archived", dot: "bg-slate-400" },
};

export function Badge({ children, tone = "neutral", className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONES[tone] || TONES.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = STATUS_MAP[status] || {
    tone: "neutral",
    label: status || "Unknown",
    dot: "bg-slate-400",
  };
  return (
    <Badge tone={meta.tone}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}
