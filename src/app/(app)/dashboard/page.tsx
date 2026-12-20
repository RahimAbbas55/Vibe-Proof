import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Database, FileText, KeyRound, ScanSearch, Wand2 } from "lucide-react";
import { AppPage, DotCard, gradeColor, PageHeader, StatusRow } from "@/components/blocks";
import { ScanForm } from "@/components/scan-form";
import { getViewer } from "@/lib/entitlements";
import { listUserScans } from "@/lib/scans";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short" });

function greeting(email: string | null): string {
  const name = (email ?? "").split("@")[0].split(/[._+-]/)[0];
  return name ? `Welcome back, ${name[0].toUpperCase()}${name.slice(1)}` : "Welcome back";
}

async function Dashboard() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/dashboard");
  const scans = await listUserScans(viewer.userId, 6);
  const latest = scans[0];

  return (
    <AppPage wide>
      <PageHeader
        eyebrow={viewer.isPro ? "Pro plan" : "Free plan"}
        title={greeting(viewer.email)}
        description="Scan an app, read the report, fix what matters first."
      >
        <Link
          href="/scan"
          className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
        >
          <ScanSearch className="size-4" aria-hidden />
          New scan
        </Link>
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {latest ? (
          <DotCard>
            <p className="text-sm font-medium text-muted-foreground">Latest score</p>
            <div className="mt-2 flex items-end gap-4">
              <span className={`font-display text-8xl leading-none tabular-nums sm:text-9xl ${gradeColor(latest.grade)}`}>
                {latest.score}
              </span>
              <span className={`mb-2 font-display text-4xl ${gradeColor(latest.grade)}`}>{latest.grade}</span>
            </div>
            <p className="mt-4 truncate text-lg">{latest.hostname}</p>
            <p className="mt-1 font-mono text-sm text-muted-foreground">
              scanned {dateFormat.format(new Date(latest.createdAt))} ·{" "}
              {latest.unlocked || viewer.isPro ? "full report" : "free report"}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={`/scan/${latest.id}`}
                className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background hover:bg-foreground/90"
              >
                Open report
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                href="/scan"
                className="inline-flex items-center rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted"
              >
                Rescan
              </Link>
            </div>
          </DotCard>
        ) : (
          <DotCard>
            <p className="text-sm font-medium text-muted-foreground">Your first scan</p>
            <p className="mt-2 font-display text-8xl leading-none sm:text-9xl">30s</p>
            <p className="mt-4 text-muted-foreground">
              to find leaked keys, an exposed database and missing defences. Paste your app&apos;s URL.
            </p>
            <div className="mt-6">
              <ScanForm />
            </div>
          </DotCard>
        )}

        <section className="rounded-3xl bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-transparent p-5 ring-1 ring-emerald-500/30 sm:p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Your plan includes</h2>
            {!viewer.isPro && (
              <Link href="/account" className="text-sm font-medium text-emerald-300 hover:underline">
                Upgrade
              </Link>
            )}
          </div>
          <div className="mt-4 space-y-3">
            <StatusRow icon={ScanSearch} title="Security scans" subtitle={viewer.isPro ? "Unlimited (fair use)" : "10 an hour"} status="done" />
            <StatusRow icon={KeyRound} title="Score and every issue" subtitle="Ranked by severity" status="done" />
            <StatusRow
              icon={Wand2}
              title="Fixes and AI prompts"
              subtitle={viewer.isPro ? "Every report unlocked" : "$9 per report, or Pro"}
              tag={viewer.isPro ? undefined : "Pro"}
              status={viewer.isPro ? "done" : "locked"}
            />
            <StatusRow
              icon={Database}
              title="Deep scan"
              subtitle="Which tables anyone can read"
              tag={viewer.isPro ? undefined : "Pro"}
              status={viewer.isPro ? "done" : "locked"}
              href="/deep-scan"
            />
          </div>
        </section>
      </div>

      <section aria-labelledby="recent-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="recent-heading" className="text-lg font-semibold">
            Recent reports
          </h2>
          {scans.length > 0 && (
            <Link href="/reports" className="text-sm text-muted-foreground hover:text-foreground">
              See all
            </Link>
          )}
        </div>
        {scans.length === 0 ? (
          <div className="mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-border/80 p-6 text-sm text-muted-foreground">
            <FileText className="size-5" aria-hidden />
            Your reports will show up here.
          </div>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {scans.map((scan) => (
              <li key={scan.id}>
                <Link
                  href={`/scan/${scan.id}`}
                  className="flex items-center gap-4 rounded-2xl border border-border/60 bg-card/30 p-4 hover:border-emerald-500/40"
                >
                  <span className={`font-display text-4xl leading-none tabular-nums ${gradeColor(scan.grade)}`}>
                    {scan.score}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{scan.hostname}</span>
                    <span className="block font-mono text-xs text-muted-foreground">
                      {dateFormat.format(new Date(scan.createdAt))} ·{" "}
                      {scan.isDemo ? "sample" : scan.unlocked || viewer.isPro ? "unlocked" : "locked"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppPage>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <AppPage wide>
          <div className="h-80 animate-pulse rounded-3xl bg-muted/40" />
        </AppPage>
      }
    >
      <Dashboard />
    </Suspense>
  );
}
