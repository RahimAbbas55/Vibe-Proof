# Vibeproof: submission note

**Live:** <LIVE URL> · **Repo:** https://github.com/RahimAbbas55/Vibe-Proof · **Loom:** <LOOM URL>

Try it in one click: press **Scan a sample app** on the home page. To pay, use Stripe's test card `4242 4242 4242 4242`, any future date and any CVC.

## The idea

Thousands of people now ship real apps built with Lovable, Bolt, Cursor or Claude Code without being developers. Those apps go live with the same few mistakes:
- secret keys bundled into the JavaScript;
- Supabase tables anyone can read because Row Level Security is off;
- missing security headers;
- downloadable source maps.

Their builders can't spot these, and existing security scanners are written for security teams.

Vibeproof is a security check written for people who build with AI. Paste your URL and in about 30 seconds you get:
- a 0–100 score;
- plain-English findings ranked by what to fix first;
- for each issue, a fix you can paste straight into the AI tool that built the app.

## User journey

1. **Landing page.** One input and a "Scan a sample app" button, so you see a real report in seconds even without an app. No sign-up.
2. **Scan.** A live checklist shows progress while the scan reads the page, the JavaScript bundles, headers and cookies.
3. **Report.** Score, grade, a one-line verdict, the detected stack and every issue with its severity and risk. One issue is unlocked as a free sample of the fix.
4. **Paywall.** Shown right under the score and sized to the problem ("Fix all 3 critical leaks…"): **$9** for this report or **$19/month** for Pro.
5. **Sign up and pay.** A quick email sign-up goes straight on to Stripe Checkout, so the purchase is tied to the account.
6. **Unlocked report.** Evidence, step-by-step fixes for the detected stack, and a copy-paste prompt for each issue.
7. **Dashboard.** Signed-in users get a sidebar with Overview, New scan, Reports, Deep scan and Plan & billing. Pro features show as locked for free users, so the upgrade is always one click away.
8. **Deep scan (Pro).**
   - Prove you own the site with a meta tag.
   - Vibeproof then checks, read-only and with the public key, which Supabase tables an anonymous visitor can read.
   - You get the SQL to lock each one down.
   - It stores row counts and column names, never data.

## Monetisation

Monetisation is built into the product, running on Stripe in test mode:
- **$9 one-off report.** Many builders scan once before launch; a subscription alone would lose them. The price is low enough to be an impulse buy next to a critical finding.
- **$19/month Pro.** Every report unlocked, unlimited scans and the deep scan. It's for people who keep shipping.
- **The paywall shows the value.** Free users see how many issues they have and how severe they are, but not the details or fixes. The details are locked on the server, so they can't be uncovered in the browser.
- **Measured.** A PostHog funnel runs from page view to scan, report, paywall, checkout and paid. The paid step is sent by the Stripe webhook, so it counts only confirmed payments, once each. Each checkout button records where it was clicked (report, sidebar, plan page, deep-scan upsell), so I can see which upsell sells.

## First 100 paying users

The buyers gather in a few clear places, and the free scan itself is the marketing.

1. **Go where builders ask for help (first 2 weeks).** Lovable, Bolt, Cursor and Supabase communities on Discord and Reddit, plus indie-hacker forums. People post "is my app safe?" and "I leaked my key" threads regularly. Answer with a useful explanation and a link to a free scan, not an ad.
2. **Build in public on X and LinkedIn.** Short posts on the most common leaks ("Your Supabase anon key is fine. Your service_role key is not."), each with a link to scan your own app.
3. **Launch-day partners.** Offer free Pro to people launching on Product Hunt and similar sites in exchange for a "Secured by Vibeproof" badge and feedback. They're pre-launch, the moment of greatest worry.
4. **Agencies and freelancers who build for clients.** A small group that buys repeatedly. Reach out directly; the $19 Pro plan pays for itself on one client.
5. **Use the funnel.** If people scan but don't pay, test the price and paywall wording with PostHog experiments. If the report converts but traffic is low, push harder on channels 1–2.

**Working assumption, to be checked against real data:** if 3–5% of scans of real apps convert, 100 paying users needs roughly 2,000–3,500 real scans, which these channels can deliver in a few weeks.

Ethics: Vibeproof scans only what any visitor's browser can already see, and the deep scan requires proof of ownership. I'll never publicise someone else's results.

## What I'd build next

- **Scheduled rescans with alerts** for Pro, so you hear when a deploy introduces a leak. This is the strongest reason to stay subscribed.
- **GitHub integration:** a check on every pull request.
- **Team / agency plan** with multiple sites and client-ready reports.
