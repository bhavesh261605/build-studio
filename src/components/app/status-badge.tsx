import { CheckCircle2, Clock, AlertTriangle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const MAP = {
  verified: { label: "Verified", icon: CheckCircle2, cls: "bg-success-soft text-success border-success/30" },
  pending: { label: "Pending", icon: Clock, cls: "bg-warning-soft text-warning-foreground border-warning/40" },
  flagged: { label: "Flagged", icon: AlertTriangle, cls: "bg-danger-soft text-destructive border-destructive/30" },
  rejected: { label: "Rejected", icon: XCircle, cls: "bg-danger-soft text-destructive border-destructive/40" },
} as const;

/** Status uses icon + text, never colour alone. */
export function OfferStatusBadge({ status, className }: { status: keyof typeof MAP; className?: string }) {
  const m = MAP[status];
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium", m.cls, className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {m.label}
    </span>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" | "danger" }) {
  const cls = {
    neutral: "bg-muted text-muted-foreground border-border",
    success: "bg-success-soft text-success border-success/30",
    warning: "bg-warning-soft text-warning-foreground border-warning/40",
    danger: "bg-danger-soft text-destructive border-destructive/30",
  }[tone];
  return <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize", cls)}>{children}</span>;
}

export function caseTone(status: string): "neutral" | "success" | "warning" | "danger" {
  if (status === "substantiated") return "danger";
  if (status === "unsubstantiated" || status === "closed") return "neutral";
  if (status === "inconclusive") return "neutral";
  return "warning";
}
