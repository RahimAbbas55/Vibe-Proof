import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck, Database, Sparkles } from "lucide-react";
import { TrackEvent } from "@/components/analytics";
import { FindingCard } from "@/components/finding-card";
import { SEVERITY_STYLE } from "@/lib/severity";
import { PaywallCard } from "@/components/paywall-card";
import { fulfillCheckoutSessionById } from "@/lib/billing";
import { canViewFullReport, getViewer } from "@/lib/entitlements";
import { getScanRow, toReport, type ScanReport } from "@/lib/scans";
import { SEVERITIES, type Grade } from "@/lib/scanner/types";

export const metadata: Metadata = {
  title: "Security report",
  robots: { index: false },
};

const GRADE_COLOR: Record<Grade, string> = {
  A: "text-emerald-400",
  B: "text-emerald-400",
  C: "text-amber-400",
  D: "text-orange-400",
  F: "text-red-400",
};

function headline(report: ScanReport): string {
  const { critical, high, medium } = report.counts;
  if (critical > 0) return `${critical} critical ${critical === 1 ? "issue" : "issues"}: secrets anyone can copy`;
  if (high > 0) return `${high} serious ${high === 1 ? "issue" : "issues"} to fix`;
  if (medium > 0) return "No leaked secrets, but some defences are missing";
  return "Looking good: nothing serious found";
}

function ScoreRing({ score, grade }: { score: number; grade: Grade }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
          className={GRADE_COLOR[grade]}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums">{score}</span>
        <span className={`text-sm font-medium ${GRADE_COLOR[grade]}`}>Grade {grade}</span>
      </div>
    </div>
  );
}

async function Report({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const sessionId = typeof query.session_id === "string" ? query.session_id : null;

  // Back from Stripe: fulfil now in case the webhook hasn't arrived yet. Idempotent.
  if (sessionId) {
    await fulfillCheckoutSessionById(sessionId).catch((err) => console.error("checkout fallback failed", err));
  }

  const [row, viewer] = await Promise.all([getScanRow(id), getViewer()]);
  if (!row) notFound();

  const report = toReport(row, canViewFullReport(row, viewer));
  const locked = report.findings.filter((f) => f.locked);

  return (
    <div className="space-y-8">
      <TrackEvent
        event="report_viewed"
        properties={{
          unlocked: report.unlocked,
          demo: report.isDemo,
          score: report.score,
          grade: report.grade,
          critical: report.counts.critical,
          findings: report.findings.length,
          supabase: report.stack.includes("Supabase"),
          own_report: !!viewer && viewer.userId === report.ownerId,
        }}
      />
      {!report.unlocked && locked.length > 0 && (
        <TrackEvent
          event="paywall_viewed"
          properties={{ placement: "report", locked: locked.length, critical: report.counts.critical, demo: report.isDemo }}
        />
      )}
      {sessionId && report.unlocked && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CircleCheck className="size-4" aria-hidden />
          Payment received. {viewer?.isPro ? "You're on Pro: every report is unlocked." : "Your full report is unlocked below."}
        </div>
      )}
      {sessionId && !report.unlocked && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          We&apos;re confirming your payment with Stripe. Refresh in a few seconds.
        </div>
      )}
      {report.isDemo && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <Sparkles className="size-4" aria-hidden />
          This is a sample report for a deliberately insecure demo app. All its keys are fake.
          <Link href="/" className="font-medium underline underline-offset-4">
            Scan your own app
          </Link>
        </div>
      )}

      <section className="flex flex-col gap-6 rounded-xl border border-border/60 bg-card/40 p-6 sm:flex-row sm:items-center">
        <ScoreRing score={report.score} grade={report.grade} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-muted-foreground">{report.url}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance">{headline(report)}</h1>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {SEVERITIES.filter((s) => s !== "info").map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${SEVERITY_STYLE[s].dot}`} aria-hidden />
                <span className="tabular-nums">{report.counts[s]}</span>
                <span className="text-muted-foreground">{SEVERITY_STYLE[s].label.toLowerCase()}</span>
              </span>
            ))}
          </div>
          {report.stack.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Detected: {report.stack.join(" · ")} · {report.stats.scriptsScanned}{" "}
              {report.stats.scriptsScanned === 1 ? "script" : "scripts"} scanned in{" "}
              {report.durationMs < 1000 ? "under a second" : `${(report.durationMs / 1000).toFixed(1)}s`}
            </p>
          )}
        </div>
      </section>

      {!report.unlocked && locked.length > 0 && (
        <PaywallCard scanId={report.id} lockedCount={locked.length} criticalCount={report.counts.critical} />
      )}

      {report.stack.includes("Supabase") && (
        <Link
          href="/deep-scan"
          className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-5 py-4 text-sm hover:bg-emerald-500/10"
        >
          <Database className="size-5 shrink-0 text-emerald-400" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">This app uses Supabase. Can strangers read your tables?</span>
            <span className="block text-muted-foreground">
              {viewer?.isPro
                ? "Run the deep database check on this site."
                : "The deep database check (Pro) tries every table the way an attacker would."}
            </span>
          </span>
          <span className="text-muted-foreground" aria-hidden>
            →
          </span>
        </Link>
      )}

      <section aria-labelledby="findings-heading" className="space-y-3">
        <h2 id="findings-heading" className="text-lg font-semibold">
          {report.findings.length} {report.findings.length === 1 ? "finding" : "findings"}
        </h2>
        {report.findings.map((finding) => (
          <FindingCard key={finding.id} finding={finding} />
        ))}
      </section>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading report">
      <div className="h-44 animate-pulse rounded-xl bg-muted/40" />
      <div className="h-32 animate-pulse rounded-xl bg-muted/40" />
      <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
    </div>
  );
}

export default function ScanPage({ params, searchParams }: PageProps<"/scan/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10">
      <Link href="/scan" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Scan another app
      </Link>
      <Suspense fallback={<ReportSkeleton />}>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
