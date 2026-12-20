import { Suspense } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { IdentifyUser } from "@/components/analytics";
import { AppSidebar } from "@/components/app-sidebar";
import { getViewer } from "@/lib/entitlements";
import { countUserScans } from "@/lib/scans";

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

/**
 * Signed-in users get the sidebar. Anyone else here is opening a shared report
 * link (or the scan page), so they get a plain header instead.
 */
async function Shell({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();

  if (!viewer) {
    return (
      <>
        <header className="border-b border-border/60">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <ShieldCheck className="size-5 text-emerald-400" aria-hidden />
              Vibeproof
            </Link>
            <nav className="flex items-center gap-3 text-sm whitespace-nowrap text-muted-foreground sm:gap-5">
              <Link href="/login" className="hover:text-foreground">
                Sign in
              </Link>
              <Link
                href="/login?mode=signup"
                className="rounded-full bg-emerald-500 px-4 py-1.5 font-medium text-emerald-950 hover:bg-emerald-400"
              >
                Get started
              </Link>
            </nav>
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </>
    );
  }

  const reportCount = await countUserScans(viewer.userId);
  const planNote = viewer.isPro
    ? viewer.cancelAt
      ? `Ends ${dateFormat.format(new Date(viewer.cancelAt))}`
      : viewer.currentPeriodEnd
        ? `Renews ${dateFormat.format(new Date(viewer.currentPeriodEnd))}`
        : null
    : null;

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <IdentifyUser userId={viewer.userId} plan={viewer.isPro ? "pro" : "free"} />
      <AppSidebar user={{ email: viewer.email, isPro: viewer.isPro, planNote, reportCount }} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex flex-1">
      <div className="hidden w-72 shrink-0 border-r border-border/60 bg-card/30 md:block" />
      <div className="flex-1 p-10">
        <div className="h-48 animate-pulse rounded-2xl bg-muted/40" />
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
