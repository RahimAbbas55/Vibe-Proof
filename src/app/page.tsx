import { Check, Cookie, FileCode2, KeyRound, ShieldHalf } from "lucide-react";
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
    features: ["Every report unlocked", "Unlimited scans", "Deep database check for sites you verify", "Cancel any time"],
    highlight: false,
  },
];

export default function Home() {
  return (
    <main>
      <section className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 pt-20 pb-16 text-center">
        <p className="mb-4 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          Built for apps made with Lovable, Bolt, Cursor and Claude Code
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Is your vibe-coded app leaking secrets?
        </h1>
        <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
          Paste your URL. In 30 seconds, see if your API keys, database or users are exposed, with fixes you can paste
          straight into your AI builder.
        </p>
        <div className="mt-10 w-full max-w-xl">
          <ScanForm />
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-5 py-16">
        <h2 className="text-center text-2xl font-semibold tracking-tight">What Vibeproof checks</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {CHECKS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-border/60 bg-card/50 p-5">
              <Icon className="size-5 text-emerald-400" aria-hidden />
              <h3 className="mt-3 font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-5 py-16">
        <h2 className="text-center text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-10 grid gap-6 sm:grid-cols-3">
          {[
            ["Paste your URL", "No sign-up, no install. We load your site the way a browser does."],
            ["Get your score", "Every issue ranked by severity, explained in plain English."],
            ["Fix it in minutes", "Unlock exact locations and copy-paste prompts for your AI builder."],
          ].map(([title, body], i) => (
            <li key={title} className="rounded-xl border border-border/60 p-5">
              <span className="font-mono text-sm text-emerald-400">0{i + 1}</span>
              <h3 className="mt-2 font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing" className="mx-auto w-full max-w-5xl scroll-mt-16 px-5 py-16">
        <h2 className="text-center text-2xl font-semibold tracking-tight">Pricing</h2>
        <p className="mt-2 text-center text-muted-foreground">Scanning is free. Pay only when you want the fixes.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-xl border p-6 ${
                plan.highlight ? "border-emerald-500/60 bg-emerald-500/5" : "border-border/60"
              }`}
            >
              <h3 className="font-medium">{plan.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{plan.blurb}</p>
              <p className="mt-4">
                <span className="text-3xl font-semibold">{plan.price}</span>
                <span className="ml-1 text-sm text-muted-foreground">{plan.cadence}</span>
              </p>
              <ul className="mt-5 space-y-2 text-sm">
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
    </main>
  );
}
