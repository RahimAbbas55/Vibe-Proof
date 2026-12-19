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

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev
```

Open http://localhost:3000.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm test` | Run unit tests |
| `npm run lint` | Lint |
| `npm run typecheck` | Type-check |
