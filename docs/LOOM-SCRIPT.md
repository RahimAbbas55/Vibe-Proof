# Loom script (about 7 minutes, camera on)

**Before recording**
- Open these tabs on the live site:
  1. the home page, signed out (use a private window);
  2. a free test account's dashboard;
  3. your Pro account's Deep scan page, with the sample site already verified;
  4. the PostHog funnel;
  5. the repo in your editor.
- Have the test card ready: `4242 4242 4242 4242`.
- Do a practice run of the scan, so you know it takes about 5–10 seconds.
- In Loom, set sharing to **anyone with the link**.

Speak naturally; the lines below are prompts, not a script to read word for word.

---

### 0:00–0:30 · Hook
*Camera on, home page visible.*
> "Hi, I'm Rahim. This is Vibeproof. People are shipping apps built with Lovable, Bolt and Cursor without being developers, and those apps leak secret keys and open their databases to anyone. Vibeproof tells you in 30 seconds whether yours does, and how to fix it."

### 0:30–1:30 · Value in the first minute
*Click **Scan a sample app**.*
> "No sign-up. One click, and here's a real scan of a deliberately insecure sample app."
- Point at the live checklist while it scans.
- On the report: the score and grade, "this leaked key caps the score", severity counts, detected stack.
- Open the free sample finding: "Every issue explains the risk in plain English. Here's what a fix looks like."

### 1:30–3:00 · Monetisation
> "The details and fixes are what people pay for."
- Point at the paywall: sized to the problem, $9 for this report or $19/month for Pro.
> "The locked details never leave the server, so you can't get around the paywall from the browser."
- Click **Unlock this report · $9** → sign up quickly → Stripe test checkout → pay with 4242.
- Back on the report: "Payment received", evidence and fixes appear.
- Click **Copy fix prompt**: "This goes straight into Cursor or Lovable. My users can't write the fix, but their AI can."

### 3:00–4:15 · Signed-in product and Pro
*Switch to the free account's dashboard.*
- Sidebar: Overview, New scan, Reports, Plan & billing.
> "Deep scan is a Pro feature, so free users see it locked, always one click from upgrading."

*Switch to the Pro account → Deep scan.*
> "Most vibe-coded apps use Supabase, and the biggest real risk is a table anyone can read. You prove you own the site with a meta tag, then the deep scan checks, read-only and with the public key, which tables anonymous visitors can read."
- Run it on the sample site: profiles readable with 1,284 rows and personal columns → critical, plus the SQL fix.
> "It stores row counts and column names, never anyone's data."
- Quick look at **Plan & billing → Manage billing**: cancelling goes through Stripe's portal, and Pro continues until the end date.

### 4:15–5:15 · Measuring it
*PostHog funnel.*
> "Monetisation is measured from day one: page view, scan, report, paywall, checkout, paid. The paid step comes from the Stripe webhook, so it only counts confirmed payments, once each. Every checkout button records where it was clicked, so I can see whether the report paywall or the sidebar sells better."

### 5:15–6:30 · Code and judgement
*Editor.*
- `src/lib/scanner/`: "The scanner is plain TypeScript with no framework code, with 75 tests."
- `safe-fetch.ts`: "Scanning URLs that users paste is a server-side request forgery risk. This blocks private and cloud-metadata addresses inside the DNS lookup, so redirects and DNS tricks can't get around it."
- `detectors/secrets.ts`: "Supabase keys are decoded, so the public anon key isn't flagged but a service_role key is. Evidence is always masked."
- Stripe webhook: "Signature checked, every event recorded once, so retries never unlock twice."
- One decision you'd defend: "No AI inside the scanner. Results have to be the same every time and explainable. AI is used only for the fix prompts."

### 6:30–7:15 · Close
> "What I cut: whole-site crawling, attack-style tests and enterprise features, because none of them help a solo builder in the first minute. Next I'd build scheduled rescans with alerts, a GitHub check on every pull request, and an agency plan. First users come from the Lovable, Cursor and Supabase communities, where people already ask 'is my app safe?'. Thanks for watching."
