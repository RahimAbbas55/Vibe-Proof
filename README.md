# Vibeproof

Is your vibe-coded app leaking secrets? Paste your URL and find out in 30 seconds.

Vibeproof scans a live web app for the mistakes AI-built apps make most often: leaked API keys (Supabase `service_role`, Stripe, OpenAI and more) in the JavaScript bundle, missing security headers, insecure cookies and exposed source maps. It gives a 0–100 score with plain-English findings and copy-paste fixes.

## Stack

- Next.js (App Router) + TypeScript, Tailwind CSS, shadcn/ui
- Supabase (Postgres + Auth)
- Stripe (test mode) for payments
- PostHog for product analytics
- Vitest for tests, Vercel for hosting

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
