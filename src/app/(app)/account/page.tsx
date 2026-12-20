import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck, Database, KeyRound, ScanSearch, Wand2 } from "lucide-react";
import { AppPage, DotCard, PageHeader, StatusRow } from "@/components/blocks";
import { fulfillCheckoutSessionById } from "@/lib/billing";
import { getViewer } from "@/lib/entitlements";

export const metadata: Metadata = { title: "Plan & billing", robots: { index: false } };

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

  const planLine = viewer.isPro
    ? viewer.cancelAt
      ? `Cancelled · Pro ends ${dateFormat.format(new Date(viewer.cancelAt))}`
      : viewer.currentPeriodEnd
        ? `$19/month · renews ${dateFormat.format(new Date(viewer.currentPeriodEnd))}`
        : "$19/month"
    : "Free scans · fixes $9 per report";

  return (
    <>
      {passwordUpdated && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CircleCheck className="size-4" aria-hidden />
          Your password has been updated.
        </div>
      )}
      {sessionId && viewer.isPro && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CircleCheck className="size-4" aria-hidden />
          Welcome to Pro. Every report and the deep scan are unlocked.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <DotCard>
          <p className="text-sm font-medium text-muted-foreground">Current plan</p>
          <p className={`mt-2 font-display text-7xl leading-none sm:text-8xl ${viewer.isPro ? "text-emerald-400" : ""}`}>
            {viewer.isPro ? "Pro" : "Free"}
          </p>
          <p className="mt-4 font-mono text-sm text-muted-foreground">{planLine}</p>
          {viewer.isPro && viewer.cancelAt && (
            <p className="mt-3 inline-flex rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-medium text-amber-200">
              Renew any time from Manage billing.
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {!viewer.isPro && (
              <form action="/api/checkout" method="post" data-placement="plan_page">
                <input type="hidden" name="plan" value="pro" />
                <button
                  type="submit"
                  className="rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
                >
                  Go Pro · $19/month
                </button>
              </form>
            )}
            {viewer.hasBillingAccount && (
              <form action="/api/portal" method="post">
                <button
                  type="submit"
                  className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted"
                >
                  Manage billing
                </button>
              </form>
            )}
          </div>
        </DotCard>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{viewer.isPro ? "Included in Pro" : "Pro unlocks"}</h2>
          <StatusRow icon={ScanSearch} title="Unlimited scans" subtitle="Fair use, up to 100 an hour" status={viewer.isPro ? "done" : "locked"} />
          <StatusRow icon={Wand2} title="Every report unlocked" subtitle="Evidence, fixes and AI prompts" status={viewer.isPro ? "done" : "locked"} />
          <StatusRow
            icon={Database}
            title="Deep scan"
            subtitle="Which database tables anyone can read"
            status={viewer.isPro ? "done" : "locked"}
            href="/deep-scan"
          />
          <StatusRow icon={KeyRound} title="Cancel any time" subtitle="Keep Pro until the period ends" status={viewer.isPro ? "done" : "locked"} />
        </section>
      </div>

      <section className="rounded-2xl border border-border/60 bg-card/30 p-5">
        <h2 className="font-medium">Sign-in</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Signed in as <span className="text-foreground">{viewer.email}</span>.{" "}
          <Link href="/forgot-password" className="font-medium text-emerald-400 underline-offset-4 hover:underline">
            Change password
          </Link>
        </p>
      </section>
    </>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <AppPage wide>
      <PageHeader title="Plan & billing" description="Your plan, what it includes and your payment details." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-muted/40" />}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </AppPage>
  );
}
