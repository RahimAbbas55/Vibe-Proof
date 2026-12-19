import type { Severity } from "@/lib/scanner/types";

/** Labels and colours per severity, shared by server and client components. */
export const SEVERITY_STYLE: Record<Severity, { label: string; badge: string; dot: string }> = {
  critical: { label: "Critical", badge: "bg-red-500/15 text-red-300 ring-red-500/30", dot: "bg-red-500" },
  high: { label: "High", badge: "bg-orange-500/15 text-orange-300 ring-orange-500/30", dot: "bg-orange-500" },
  medium: { label: "Medium", badge: "bg-amber-500/15 text-amber-300 ring-amber-500/30", dot: "bg-amber-400" },
  low: { label: "Low", badge: "bg-sky-500/15 text-sky-300 ring-sky-500/30", dot: "bg-sky-400" },
  info: { label: "Info", badge: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30", dot: "bg-zinc-400" },
};
