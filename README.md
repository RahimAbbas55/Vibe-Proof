# Vibeproof

Is your vibe-coded app leaking secrets? Paste your URL and find out in 30 seconds.

Vibeproof scans a live web app for the mistakes AI-built apps make most often: leaked API keys (Supabase `service_role`, Stripe, OpenAI and more) in the JavaScript bundle, missing security headers, insecure cookies and exposed source maps. It gives a 0–100 score with plain-English findings and copy-paste fixes.

## Stack

- Next.js (App Router) + TypeScript, Tailwind CSS, shadcn/ui
- Supabase (Postgres + Auth)
- Stripe (test mode) for payments
- PostHog for product analytics
- Vitest for tests, Vercel for hosting

## How the scanner works

`src/lib/scanner/` is a self-contained engine with no framework code, so it is easy to test.

1. **Fetch the page safely** (`safe-fetch.ts`). User-supplied URLs are an SSRF risk, so the fetcher only allows http/https, refuses private, loopback and cloud-metadata addresses (checked inside the DNS lookup, so redirects and DNS rebinding can't get around it), re-validates every redirect, caps response sizes and times out.
2. **Collect the JavaScript.** It reads `<script src>` and module preloads, then follows code-split chunks (Next.js and Vite) breadth-first, up to 60 same-site scripts within a 25-second budget. Third-party scripts like analytics are skipped.
3. **Run the detectors** (`detectors/`):
   - `secrets.ts`: 19 key types. Supabase JWTs are decoded so only `service_role` keys are flagged, not the public anon key. Placeholders are ignored and evidence is always masked.
   - `headers.ts`: CSP, HSTS, clickjacking protection, nosniff, Referrer-Policy, Permissions-Policy, X-Powered-By, wildcard CORS.
   - `cookies.ts`: Secure, HttpOnly (session cookies only, not analytics) and SameSite.
   - `platform.ts`: stack detection, HTTPS and HTTP→HTTPS redirect, source maps (only when the `.map` file is actually downloadable), Supabase and Firebase usage.
4. **Score it** (`score.ts`): 0–100 and a letter grade. Any leaked secret caps the score at 35 (F), so good headers can't hide a critical leak.
5. **Fix guides** (`fixes.ts`): hand-written steps and a copy-paste prompt for Cursor, Lovable or Claude Code for every rule, tailored to the detected stack. This is the paid part of the report.

## Data and API

- **Database** (`supabase/migrations/0001_init.sql`): `profiles` (billing state, created automatically on sign-up), `scans` (full results) and `stripe_events` (webhook idempotency). RLS is on with no policies and grants are revoked from `anon` and `authenticated`, so only the server can read or write.
- **`POST /api/scan`** takes `{ "url": "..." }` or `{ "demo": true }`, validates the URL, applies an hourly limit (free: 10 scans per IP, stored only as a salted hash; Pro: 100 per account as a fair-use cap; the sample app never counts), runs the scan, saves it and returns its id.
- **Locked reports** (`src/lib/scans.ts`): the server builds the report sent to the browser. Until a report is unlocked, findings carry only their title, severity and description. Evidence, file locations and fix guides never leave the server, so the paywall can't be bypassed from DevTools. One low-severity finding is unlocked as a free sample.
- **Payments** (`src/lib/billing.ts`, `src/app/api/checkout`, `src/app/api/stripe/webhook`): Stripe Checkout in `payment` mode for the $9 report and `subscription` mode for $19/month Pro. The webhook verifies Stripe's signature on the raw body, records each event id in `stripe_events` so retries are processed once, and unlocks the report or syncs the subscription. The success page also confirms the Checkout Session with Stripe, so the report unlocks even if the webhook is slow. Billing changes and cancellations go through the Stripe customer portal (`/api/portal`).
- **Accounts** (`src/app/auth`): email and password via Supabase Auth. New passwords get a live strength meter and are checked on the server (`src/lib/password.ts`): at least 8 characters, not a common leaked password, not built from the email address. Forgotten passwords are reset by email: the link lands on `/auth/callback`, which signs the user in, then `/reset-password` sets the new one. The reset form never reveals whether an email has an account.
- **Cancellation**: Pro users cancel in the Stripe customer portal. The webhook stores the end date (`profiles.cancel_at`), the account page shows "Cancelled · Pro ends …", and access continues until then.
- **Deep scan** (Pro, `/deep-scan`, `src/lib/scanner/deep.ts`, `src/lib/sites.ts`): the user proves they own a site with a `<meta name="vibeproof-verification">` tag (or `/.well-known/vibeproof.txt`). The check then finds the Supabase project and public key in that site's own JavaScript, collects table names from the project's API schema (if it's public) and from `supabase.from("…")` calls in the code, and tries to read one row of each table as an anonymous visitor. It only reads, never writes, and stores table names, row counts and column names, never row values. Tables with personal columns (email, name, phone…) are critical; each finding comes with the SQL to turn on Row Level Security. Stored in `sites` (`supabase/migrations/0003_sites.sql`). The sample app has a stand-in Supabase API so the check can be demoed.
- **Analytics** (PostHog; `src/instrumentation-client.ts`, `src/lib/analytics.ts`, `src/lib/analytics-server.ts`): off until `NEXT_PUBLIC_POSTHOG_KEY` is set. Events go through `/ingest` on our own domain so ad blockers don't drop them. Funnel: `$pageview` → `scan_started` → `scan_completed` → `report_viewed` → `paywall_viewed` → `checkout_started` (with the button's placement) → `purchase_completed`. The purchase is sent by the Stripe webhook after the event id is recorded, so it's counted once and only when Stripe confirms. Also tracked: `signed_up`, `fix_prompt_copied`, `locked_feature_clicked`, `billing_portal_opened`, `subscription_cancel_scheduled`, `subscription_ended`, and the deep scan steps. Signed-in users are identified by user id only (no email), and report URLs are stripped of their scan id before sending.
- **Access** (`src/lib/entitlements.ts`): a report's full findings are shown when that report was bought (for anyone with its link) or the viewer has an active Pro subscription (`active`, `trialing` or `past_due`).
- **Demo app** (`/demo/leaky-app`): a deliberately insecure sample ("TaskPilot") behind the "Scan a sample app" button. Its keys are fake, derived at runtime from a per-deployment seed, so nothing secret-looking is committed.

## User journey

1. **Home (`/`)**: one input, "Scan my app", plus "Scan a sample app" so a first-time visitor sees a real report in seconds without an app of their own. Below: what's checked, how it works and pricing.
2. **Scanning**: a live checklist (loading page → reading bundles → looking for keys → headers → scoring) while the scan runs.
3. **Report (`/scan/[id]`)**: score ring and grade, a one-line verdict, severity counts and the detected stack. Every finding shows its title, severity and plain-English risk; one low-severity finding is unlocked as a sample of the paid fix.
4. **Paywall**: right under the score, sized to the problem ("Fix all 3 critical leaks before someone else finds them"), with a $9 one-off unlock and $19/month Pro.
5. **Sign up, then pay**: a buyer who isn't signed in creates an account (email and password) and goes straight on to Stripe Checkout, so the purchase stays tied to them on any device.
6. **Unlocked report**: back from Stripe, every finding shows its evidence, a step-by-step fix for the detected stack and a copy-paste prompt for Cursor, Lovable or Bolt.
7. **Dashboard (`/dashboard`)**: signed-in users land here (visiting `/` or `/login` redirects them). A sidebar links Overview, New scan (`/scan`), Reports (`/reports`), Deep scan and Plan & billing (`/account`). Free users see Deep scan locked with an upgrade card; Pro users get it unlocked. Shared report links still open for signed-out visitors, with a plain header instead of the sidebar.
8. **Deep scan (`/deep-scan`, Pro)**: from the sidebar, or from a report that detected Supabase. Add a site, paste the verification tag, verify, then run the check to see which tables anyone can read, how many rows, and the SQL to fix each one.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
# Run each file in supabase/migrations/ in order, in the Supabase SQL editor
npm run dev
```

Open http://localhost:3000.

To test payments locally, forward Stripe's webhooks in a second terminal and put the `whsec_…` secret it prints in `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.payment_failed --forward-to localhost:3000/api/stripe/webhook
```

Pay with the test card `4242 4242 4242 4242`, any future expiry and any CVC. In Supabase, turn off **Authentication → Email → Confirm email** so sign-up goes straight to checkout. In Stripe, save the **customer portal** settings once so Manage billing works. For password reset links, add `<your app URL>/auth/callback` under Supabase **Authentication → URL Configuration → Redirect URLs**.

## Deploy (Vercel)

1. Import the GitHub repo in Vercel. The defaults (Next.js, `npm run build`) are right.
2. Add every variable from `.env.example`, with `NEXT_PUBLIC_APP_URL` set to the production URL (e.g. `https://vibeproof.vercel.app`).
3. In Stripe (test mode), add a webhook endpoint at `<app URL>/api/stripe/webhook` for the same six events as the `stripe listen` command above, and put its signing secret in `STRIPE_WEBHOOK_SECRET`. It is not the same secret as `stripe listen` prints.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to the app URL and add `<app URL>/auth/callback` to Redirect URLs.
5. Redeploy so the variables take effect.

Scanning private and local addresses is switched on only in development, so the live scanner can't be pointed at internal networks.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm test` | Run unit tests |
| `npm run lint` | Lint |
| `npm run typecheck` | Type-check |
