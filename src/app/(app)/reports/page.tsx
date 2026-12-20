import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Lock, ScanSearch, Unlock } from "lucide-react";
import { AppPage, gradeColor, PageHeader } from "@/components/blocks";
import { getViewer } from "@/lib/entitlements";
import { listUserScans } from "@/lib/scans";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

async function Reports() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/reports");
  const scans = await listUserScans(viewer.userId, 100);

  if (scans.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border/80 p-12 text-center">
        <FileText className="size-8 text-muted-foreground" aria-hidden />
        <p className="font-medium">No reports yet</p>
        <p className="text-sm text-muted-foreground">Every app you scan or unlock shows up here.</p>
        <Link
          href="/scan"
          className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
        >
          <ScanSearch className="size-4" aria-hidden />
          Run your first scan
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-card/30">
      {scans.map((scan) => {
        const unlocked = scan.unlocked || viewer.isPro;
        return (
          <li key={scan.id}>
            <Link href={`/scan/${scan.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-muted/40">
              <span className={`w-14 font-display text-4xl leading-none tabular-nums ${gradeColor(scan.grade)}`}>
                {scan.score}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {scan.hostname}
                  {scan.isDemo && <span className="ml-2 text-xs font-normal text-muted-foreground">sample</span>}
                </span>
                <span className="block font-mono text-xs text-muted-foreground">
                  grade {scan.grade} · {dateFormat.format(new Date(scan.createdAt))}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  unlocked ? "bg-emerald-500/10 text-emerald-300" : "bg-muted text-muted-foreground"
                }`}
              >
                {unlocked ? <Unlock className="size-3" aria-hidden /> : <Lock className="size-3" aria-hidden />}
                {unlocked ? "Unlocked" : "Locked"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function ReportsPage() {
  return (
    <AppPage>
      <PageHeader title="Reports" description="Every app you've scanned or unlocked." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted/40" />}>
        <Reports />
      </Suspense>
    </AppPage>
  );
}
