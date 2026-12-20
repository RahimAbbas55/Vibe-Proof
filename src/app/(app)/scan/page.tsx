import type { Metadata } from "next";
import { Cookie, FileCode2, KeyRound, ShieldHalf } from "lucide-react";
import { AppPage, DotCard, PageHeader, StatusRow } from "@/components/blocks";
import { ScanForm } from "@/components/scan-form";

export const metadata: Metadata = { title: "New scan", robots: { index: false } };

export default function NewScanPage() {
  return (
    <AppPage>
      <PageHeader
        eyebrow="Basic scan"
        title="Scan an app"
        description="We load your site the way a browser does, read its JavaScript and check how it's served. Nothing is installed or changed."
      />
      <DotCard>
        <p className="font-display text-7xl leading-none sm:text-8xl">30s</p>
        <p className="mt-3 mb-6 font-mono text-sm text-muted-foreground">
          up to 60 scripts · 19 key types · headers · cookies · HTTPS
        </p>
        <ScanForm />
      </DotCard>
      <section aria-labelledby="checks-heading" className="space-y-3">
        <h2 id="checks-heading" className="text-lg font-semibold">
          What this scan checks
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <StatusRow icon={KeyRound} title="Leaked secret keys" subtitle="Supabase, Stripe, OpenAI, AWS and more" status="done" />
          <StatusRow icon={ShieldHalf} title="Exposed database" subtitle="Supabase and Firebase setup" status="done" />
          <StatusRow icon={FileCode2} title="Security headers" subtitle="CSP, HSTS, clickjacking, CORS" status="done" />
          <StatusRow icon={Cookie} title="Cookies and HTTPS" subtitle="Flags, redirects, source maps" status="done" />
        </div>
      </section>
    </AppPage>
  );
}
