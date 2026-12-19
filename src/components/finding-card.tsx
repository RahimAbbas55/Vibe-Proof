"use client";

import { useState } from "react";
import { Check, Copy, Lock } from "lucide-react";
import type { ReportFinding } from "@/lib/scans";
import type { Severity } from "@/lib/scanner/types";

export const SEVERITY_STYLE: Record<Severity, { label: string; badge: string; dot: string }> = {
  critical: { label: "Critical", badge: "bg-red-500/15 text-red-300 ring-red-500/30", dot: "bg-red-500" },
  high: { label: "High", badge: "bg-orange-500/15 text-orange-300 ring-orange-500/30", dot: "bg-orange-500" },
  medium: { label: "Medium", badge: "bg-amber-500/15 text-amber-300 ring-amber-500/30", dot: "bg-amber-400" },
  low: { label: "Low", badge: "bg-sky-500/15 text-sky-300 ring-sky-500/30", dot: "bg-sky-400" },
  info: { label: "Info", badge: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30", dot: "bg-zinc-400" },
};

function SeverityBadge({ severity }: { severity: Severity }) {
  const style = SEVERITY_STYLE[severity];
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${style.badge}`}>
      {style.label}
    </span>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-border/60 px-2.5 py-1 text-xs font-medium hover:bg-muted"
    >
      {copied ? <Check className="size-3.5 text-emerald-400" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : "Copy prompt"}
    </button>
  );
}

/** Placeholder shown where the paid details would be. No real data is in the page. */
function LockedDetails() {
  return (
    <div className="relative mt-4 overflow-hidden rounded-lg border border-dashed border-border/60">
      <div aria-hidden className="space-y-2 p-4 blur-[3px] select-none">
        <div className="h-3 w-2/3 rounded bg-muted" />
        <div className="h-3 w-5/6 rounded bg-muted" />
        <div className="h-3 w-1/2 rounded bg-muted" />
      </div>
      <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Lock className="size-4" aria-hidden />
        Location, evidence and step-by-step fix are in the full report
      </div>
    </div>
  );
}

export function FindingCard({ finding }: { finding: ReportFinding }) {
  return (
    <article className="rounded-xl border border-border/60 bg-card/40 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={finding.severity} />
        <h3 className="font-medium">{finding.title}</h3>
        {!finding.locked && (
          <span className="ml-auto text-xs font-medium text-emerald-400">Unlocked</span>
        )}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{finding.description}</p>

      {finding.locked ? (
        <LockedDetails />
      ) : (
        <div className="mt-4 space-y-4 text-sm">
          {(finding.evidence || finding.locations.length > 0) && (
            <div className="rounded-lg bg-muted/40 p-3 font-mono text-xs">
              {finding.evidence && <p className="break-all">{finding.evidence}</p>}
              {finding.locations.map((loc) => (
                <p key={loc} className="mt-1 break-all text-muted-foreground">
                  {loc}
                </p>
              ))}
            </div>
          )}

          <div>
            <p className="font-medium">{finding.fix.summary}</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
              {finding.fix.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-emerald-300">Prompt for Cursor, Lovable or Claude Code</p>
              <CopyButton text={finding.fix.aiPrompt} />
            </div>
            <pre className="mt-2 font-mono text-xs whitespace-pre-wrap text-muted-foreground">{finding.fix.aiPrompt}</pre>
          </div>
        </div>
      )}
    </article>
  );
}
