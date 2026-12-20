import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck, Database } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { fulfillCheckoutSessionById } from "@/lib/billing";
import { getViewer } from "@/lib/entitlements";
import { listUserScans } from "@/lib/scans";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

async function AccountContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const sessionId = typeof query.session_id === "string" ? query.session_id : null;
  const passwordUpdated = query.password === "updated";
  if (sessionId) {
    await fulfillCheckoutSessionById(sessionId).catch((err) => console.error("checkout fallback failed", err));
  }

  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/account");
  const scans = await listUserScans(viewer.userId);

  return (
    <div className="space-y-8">
      {passwordUpdated && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CircleCheck className="size-4" aria-hidden />
          Your password has been updated.
        </div>
      )}

      {sessionId && viewer.isPro && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CircleCheck className="size-4" aria-hidden />
          Welcome to Pro. Every report is unlocked.
        </div>
      )}

      <section className="rounded-xl border border-border/60 bg-card/40 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{viewer.email}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {viewer.isPro ? "Pro plan" : "Free plan"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {viewer.isPro
                ? viewer.cancelAt
                  ? "Unlimited scans and every report unlocked until your plan ends."
                  : `Unlimited scans and every report unlocked${
                      viewer.currentPeriodEnd ? `. Renews ${dateFormat.format(new Date(viewer.currentPeriodEnd))}` : ""
                    }.`
                : "Free scans, with fixes unlocked per report or with Pro."}
            </p>
            {viewer.isPro && viewer.cancelAt && (
              <p className="mt-3 inline-flex rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-medium text-amber-200">
                Cancelled · Pro ends {dateFormat.format(new Date(viewer.cancelAt))}. Renew any time from Manage billing.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {viewer.hasBillingAccount && (
              <form action="/api/portal" method="post">
                <button type="submit" className="h-9 rounded-lg border border-border/80 px-3 text-sm font-medium hover:bg-muted">
                  Manage billing
                </button>
              </form>
            )}
            {!viewer.isPro && (
              <form action="/api/checkout" method="post">
                <input type="hidden" name="plan" value="pro" />
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-emerald-500 px-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
                >
                  Go Pro · $19/month
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <Link
        href="/sites"
        className="flex items-center gap-4 rounded-xl border border-border/60 bg-card/40 p-5 hover:bg-muted/40"
      >
        <Database className="size-5 shrink-0 text-emerald-400" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Deep database check</span>
          <span className="block text-sm text-muted-foreground">
            {viewer.isPro
              ? "Verify a site you own and see which of its Supabase tables anyone can read."
              : "Pro: see which of your Supabase tables anyone can read."}
          </span>
        </span>
        <span className="text-sm text-muted-foreground" aria-hidden>
          →
        </span>
      </Link>

      <section aria-labelledby="scans-heading">
        <h2 id="scans-heading" className="text-lg font-semibold">
          Your scans
        </h2>
        {scans.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No scans yet.{" "}
            <Link href="/" className="font-medium text-emerald-400 underline-offset-4 hover:underline">
              Scan your app
            </Link>
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/60 rounded-xl border border-border/60">
            {scans.map((scan) => (
              <li key={scan.id}>
                <Link href={`/scan/${scan.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/40">
                  <span className="w-10 font-semibold tabular-nums">{scan.score}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {scan.hostname}
                    {scan.isDemo && <span className="ml-2 text-xs text-muted-foreground">sample</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {scan.unlocked || viewer.isPro ? "Unlocked" : "Locked"} · {dateFormat.format(new Date(scan.createdAt))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={signOut}>
        <button type="submit" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Sign out
        </button>
      </form>
    </div>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10">
      <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-muted/40" />}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
