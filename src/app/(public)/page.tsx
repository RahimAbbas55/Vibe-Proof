import Link from "next/link";
import { Check, Cookie, Database, FileCode2, FileSearch, KeyRound, ShieldHalf, Wand2 } from "lucide-react";
import { DotCard, StatusRow } from "@/components/blocks";
import { ScanForm } from "@/components/scan-form";

const CHECKS = [
  {
    icon: KeyRound,
    title: "Leaked secret keys",
    body: "Supabase service_role, Stripe, OpenAI, Anthropic, AWS, GitHub and 13 more, hidden in your JavaScript bundle.",
  },
  {
    icon: ShieldHalf,
    title: "Exposed database",
    body: "Supabase and Firebase apps where Row Level Security or Security Rules are the only thing standing between strangers and your data.",
  },
  {
    icon: FileCode2,
    title: "Missing security headers",
    body: "CSP, HSTS, clickjacking protection and more: the browser defences AI builders almost never turn on.",
  },
  {
    icon: Cookie,
    title: "Unsafe cookies and HTTPS",
    body: "Session cookies readable by scripts, missing HTTPS redirects and public source maps.",
  },
];

const PLANS = [
  {
    name: "Free scan",
    price: "$0",
    cadence: "",
    blurb: "See what's wrong.",
    features: ["Security score and grade", "Every issue, ranked by severity", "Plain-English risk for each one", "One sample fix"],
    highlight: false,
  },
  {
    name: "Full report",
    price: "$9",
    cadence: "one-off",
    blurb: "Fix this app today.",
    features: [
      "Exact file and masked evidence for every issue",
      "Step-by-step fix for each one",
      "Copy-paste prompts for Cursor, Lovable and Bolt",
      "Tailored to your stack",
    ],
    highlight: true,
  },
  {
    name: "Pro",
    price: "$19",
    cadence: "/month",
    blurb: "Every app you ship.",
    features: ["Every report unlocked", "Unlimited scans (fair use)", "Deep scan: which database tables anyone can read", "Cancel any time"],
    highlight: false,
  },
];

const STEPS = [
  ["Paste your URL", "No sign-up, no install. We load your site the way a browser does."],
  ["Get your score", "Every issue ranked by severity, explained in plain English."],
  ["Fix it in minutes", "Unlock exact locations and copy-paste prompts for your AI builder."],
];

export default function Home() {
  return (
    <main>
      {/* Hero */}
      <section
        id="scan"
        className="mx-auto grid w-full max-w-6xl scroll-mt-20 items-center gap-10 px-5 pt-16 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-24"
      >
        <div>
          <p className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            Built for apps made with Lovable, Bolt, Cursor and Claude Code
          </p>
          <h1 className="mt-6 text-5xl font-semibold tracking-tight text-balance sm:text-6xl">
            Is your vibe-coded app leaking secrets?
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
            Paste your URL. See if your API keys, database or users are exposed, with fixes you can paste straight into
            your AI builder.
          </p>
          <div className="mt-8 max-w-xl">
            <ScanForm />
          </div>
        </div>

        <div className="space-y-4">
          <DotCard>
            <p className="text-sm font-medium text-muted-foreground">Your report in</p>
            <p className="mt-1 font-display text-[7rem] leading-none sm:text-[9rem]">30s</p>
            <p className="mt-3 font-mono text-sm text-muted-foreground">no sign-up · nothing installed · read-only</p>
          </DotCard>
          <section className="rounded-3xl bg-gradient-to-br from-emerald-500/25 via-emerald-500/10 to-transparent p-5 ring-1 ring-emerald-500/30">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">What you get</h2>
              <span className="text-xs text-emerald-200/80">free to start</span>
            </div>
            <div className="mt-4 space-y-2.5">
              <StatusRow icon={FileSearch} title="Score and every issue" subtitle="Ranked, in plain English" tag="free" status="done" />
              <StatusRow icon={Wand2} title="Fixes and AI prompts" subtitle="Exact file, step by step" tag="$9" status="todo" />
              <StatusRow icon={Database} title="Deep scan" subtitle="Which tables anyone can read" tag="Pro" status="todo" />
            </div>
          </section>
        </div>
      </section>

      {/* Checks */}
      <section id="checks" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-16">
        <p className="text-sm font-medium text-emerald-400">What Vibeproof checks</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight">
          The mistakes AI builders make, found before anyone else finds them.
        </h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {CHECKS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-3xl border border-border/60 bg-card/40 p-6">
              <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-6xl px-5 py-16">
        <p className="text-sm font-medium text-emerald-400">How it works</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Three steps, one coffee.</h2>
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="rounded-3xl border border-border/60 bg-card/40 p-6">
              <span className="font-display text-6xl leading-none text-emerald-400/90">0{i + 1}</span>
              <h3 className="mt-4 text-lg font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-16">
        <p className="text-sm font-medium text-emerald-400">Pricing</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Scanning is free. Pay only for the fixes.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-3xl border p-6 ${
                plan.highlight ? "border-emerald-500/60 bg-emerald-500/5" : "border-border/60 bg-card/40"
              }`}
            >
              <h3 className="font-medium">{plan.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{plan.blurb}</p>
              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="font-display text-6xl leading-none">{plan.price}</span>
                <span className="text-sm text-muted-foreground">{plan.cadence}</span>
              </p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Closing call to action */}
      <section className="mx-auto w-full max-w-6xl px-5 pt-8 pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 p-8 text-emerald-950 sm:p-12">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Shipped something this week? Check it before your users do.
          </h2>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="#scan" className="rounded-full bg-emerald-950 px-6 py-3 text-sm font-semibold text-emerald-50 hover:bg-emerald-900">
              Scan my app
            </Link>
            <Link
              href="/login?mode=signup"
              className="rounded-full border border-emerald-950/30 px-6 py-3 text-sm font-semibold hover:bg-emerald-950/10"
            >
              Create a free account
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
