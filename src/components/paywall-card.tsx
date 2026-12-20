import { Check, Lock } from "lucide-react";

/**
 * The upgrade offer on a locked report. Plain HTML forms that POST to the
 * checkout route, which redirects to Stripe, so they work without JavaScript.
 */
export function PaywallCard({ scanId, lockedCount, criticalCount }: { scanId: string; lockedCount: number; criticalCount: number }) {
  const headline =
    criticalCount > 0
      ? `Fix ${criticalCount === 1 ? "the critical leak" : `all ${criticalCount} critical leaks`} before someone else finds ${criticalCount === 1 ? "it" : "them"}`
      : `Unlock the fixes for ${lockedCount} ${lockedCount === 1 ? "issue" : "issues"}`;

  return (
    <section
      aria-labelledby="paywall-heading"
      className="rounded-xl border border-emerald-500/40 bg-gradient-to-b from-emerald-500/10 to-transparent p-6"
    >
      <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
        <Lock className="size-4" aria-hidden />
        {lockedCount} {lockedCount === 1 ? "finding is" : "findings are"} locked
      </div>
      <h2 id="paywall-heading" className="mt-2 text-xl font-semibold tracking-tight text-balance">
        {headline}
      </h2>
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {[
          "Exact file and masked key for every issue",
          "Step-by-step fix, tailored to your stack",
          "Copy-paste prompts for Cursor, Lovable and Bolt",
          "Rescan any time to confirm it's fixed",
        ].map((item) => (
          <li key={item} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <form action="/api/checkout" method="post" className="flex-1" data-placement="report_paywall">
          <input type="hidden" name="plan" value="report" />
          <input type="hidden" name="scanId" value={scanId} />
          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
          >
            Unlock this report · $9
          </button>
        </form>
        <form action="/api/checkout" method="post" className="flex-1" data-placement="report_paywall">
          <input type="hidden" name="plan" value="pro" />
          <input type="hidden" name="scanId" value={scanId} />
          <button
            type="submit"
            className="h-11 w-full rounded-lg border border-border/80 px-4 text-sm font-semibold hover:bg-muted"
          >
            Go Pro · $19/month, every report
          </button>
        </form>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">One-off payment for this report, or Pro for unlimited scans. Secure checkout by Stripe.</p>
    </section>
  );
}
