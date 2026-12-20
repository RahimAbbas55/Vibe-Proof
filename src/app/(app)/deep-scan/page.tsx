import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CircleCheck, Database, Globe, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { TrackEvent } from "@/components/analytics";
import { AppPage, DotCard, PageHeader, StatusRow } from "@/components/blocks";
import { FindingCard } from "@/components/finding-card";
import { AddSiteForm, CopyText, DeepCheckButton, RemoveSiteButton, VerifyButton } from "@/components/site-forms";
import { getViewer } from "@/lib/entitlements";
import type { DeepCheckResult, TableAccess } from "@/lib/scanner/deep";
import { getFix } from "@/lib/scanner/fixes";
import type { ReportFinding } from "@/lib/scans";
import { listSites, VERIFICATION_FILE, VERIFICATION_META, type Site } from "@/lib/sites";

export const metadata: Metadata = { title: "Deep scan", robots: { index: false } };

const dateTime = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const ACCESS_LABEL: Record<TableAccess, { label: string; className: string }> = {
  readable: { label: "Anyone can read", className: "text-red-300" },
  no_rows_visible: { label: "Protected (no rows visible)", className: "text-emerald-300" },
  protected: { label: "Protected (access denied)", className: "text-emerald-300" },
  not_found: { label: "Not found", className: "text-muted-foreground" },
  error: { label: "Couldn't check", className: "text-amber-300" },
};

function StatusNote({ result }: { result: DeepCheckResult }) {
  const text: Record<Exclude<DeepCheckResult["status"], "ok">, string> = {
    no_supabase: "We didn't find a Supabase project in this page's code. The deep check currently covers Supabase apps.",
    no_key: "We found a Supabase project but no public key in the page's code, so the browser can't be reading your tables directly.",
    no_tables:
      "Your Supabase API doesn't list its tables publicly, and the page's code doesn't name any. Nothing for an anonymous visitor to read that we could find.",
  };
  if (result.status === "ok") return null;
  return <p className="text-sm text-muted-foreground">{text[result.status]}</p>;
}

function Results({ result }: { result: DeepCheckResult }) {
  const readable = result.tables.filter((t) => t.access === "readable");
  const findings: ReportFinding[] = result.findings.map((f) => ({ ...f, locked: false, fix: getFix(f) }));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {result.status === "ok" &&
          (readable.length > 0 ? (
            <span className="flex items-center gap-1.5 font-medium text-red-300">
              <TriangleAlert className="size-4" aria-hidden />
              {readable.length} of {result.tables.length} {result.tables.length === 1 ? "table is" : "tables are"} readable by anyone
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-emerald-300">
              <CircleCheck className="size-4" aria-hidden />
              All {result.tables.length} tables we found are protected
            </span>
          ))}
        <span className="text-muted-foreground">
          Checked {dateTime.format(new Date(result.checkedAt))}
          {result.supabaseRef && ` · ${result.supabaseRef}.supabase.co`}
        </span>
      </div>
      <StatusNote result={result} />

      {result.tables.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border/60">
                <th scope="col" className="px-3 py-2 font-medium">Table</th>
                <th scope="col" className="px-3 py-2 font-medium">Anonymous access</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Rows exposed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {result.tables.map((t) => (
                <tr key={t.name}>
                  <td className="px-3 py-2 font-mono text-xs">{t.name}</td>
                  <td className={`px-3 py-2 ${ACCESS_LABEL[t.access].className}`}>
                    {ACCESS_LABEL[t.access].label}
                    {t.sensitiveColumns.length > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">incl. {t.sensitiveColumns.slice(0, 3).join(", ")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {t.access === "readable" ? (t.rowCount?.toLocaleString("en") ?? "Yes") : "0"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {findings.length > 0 && (
        <div className="space-y-3">
          {findings.map((f) => (
            <FindingCard key={f.id} finding={f} />
          ))}
        </div>
      )}
    </div>
  );
}

function SiteCard({ site }: { site: Site }) {
  const metaTag = `<meta name="${VERIFICATION_META}" content="${site.token}" />`;
  return (
    <li className="space-y-4 rounded-xl border border-border/60 bg-card/40 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-medium">{site.url}</span>
        {site.isDemo && <span className="text-xs text-muted-foreground">sample app</span>}
        {site.verifiedAt ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
            <ShieldCheck className="size-3.5" aria-hidden />
            Verified
          </span>
        ) : (
          <span className="text-xs font-medium text-amber-300">Not verified</span>
        )}
        <RemoveSiteButton siteId={site.id} />
      </div>

      {!site.verifiedAt ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Prove this site is yours so we can check its database. Add this tag inside the <code>&lt;head&gt;</code> of
            the page above, deploy, then press Verify.
          </p>
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-3">
            <code className="min-w-0 flex-1 break-all font-mono text-xs">{metaTag}</code>
            <CopyText text={metaTag} label="Copy tag" />
          </div>
          <p className="text-xs text-muted-foreground">
            Or serve the code <code className="font-mono">{site.token}</code> as plain text at{" "}
            <code className="font-mono">{VERIFICATION_FILE}</code>. With Lovable or Bolt, paste the tag into your
            index.html, or ask the AI to add it.
          </p>
          <VerifyButton siteId={site.id} />
        </div>
      ) : (
        <div className="space-y-4">
          <DeepCheckButton siteId={site.id} again={!!site.deepCheck} />
          {site.deepCheck && <Results result={site.deepCheck} />}
        </div>
      )}
    </li>
  );
}

async function SitesContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/deep-scan");

  if (!viewer.isPro) {
    return (
      <div className="grid gap-6 xl:grid-cols-2">
        <TrackEvent event="paywall_viewed" properties={{ placement: "deep_scan" }} />
        <DotCard>
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-400">
            <Lock className="size-4" aria-hidden />
            Pro feature
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">See which of your tables anyone can download</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            The basic scan tells you your app uses Supabase. The deep scan goes further: it finds every table your app
            exposes, tries to read each one the way a stranger would, and gives you the SQL to fix it.
          </p>
          <form action="/api/checkout" method="post" className="mt-6" data-placement="deep_scan_upsell">
            <input type="hidden" name="plan" value="pro" />
            <button
              type="submit"
              className="rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400"
            >
              Go Pro · $19/month
            </button>
          </form>
        </DotCard>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">How it works</h2>
          <StatusRow icon={Globe} title="Add your site" subtitle="The page that loads your app" status="locked" />
          <StatusRow icon={ShieldCheck} title="Prove it's yours" subtitle="Paste one meta tag, press Verify" status="locked" />
          <StatusRow icon={Database} title="Run the deep scan" subtitle="Every table, rows exposed, SQL fix" status="locked" />
        </section>
      </div>
    );
  }

  const sites = await listSites(viewer.userId);
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border/60 bg-card/40 p-5">
        <h2 className="font-medium">Add a site you own</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Enter the page that loads your app. We only read: we never write to your database, and we keep row counts
          and column names, never your data.
        </p>
        <AddSiteForm />
      </section>
      {sites.length > 0 && (
        <ul className="space-y-4">
          {sites.map((site) => (
            <SiteCard key={site.id} site={site} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function DeepScanPage() {
  return (
    <AppPage>
      <PageHeader
        eyebrow="Pro tool"
        title="Deep scan"
        description="Find out which of your Supabase tables a stranger can download, using only the public key in your app."
      />
      <Suspense fallback={<div className="h-48 animate-pulse rounded-3xl bg-muted/40" />}>
        <SitesContent />
      </Suspense>
    </AppPage>
  );
}
