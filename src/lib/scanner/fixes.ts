import type { Finding } from "./types";

/**
 * Fix guides: the paid part of a report. Written by hand rather than generated,
 * so they are instant, free to serve and always correct.
 */

export interface Fix {
  /** One line: what to do. */
  summary: string;
  /** Ordered, concrete steps. */
  steps: string[];
  /** A prompt to paste into Cursor, Lovable, Bolt or Claude Code. */
  aiPrompt: string;
}

type FixContext = Pick<Finding, "ruleId" | "evidence" | "locations"> & { stack?: string[] };

/** Where to revoke and reissue each provider's key. */
const ROTATE_AT: Record<string, string> = {
  "secret.supabase_service_role": "Supabase dashboard → Project Settings → API Keys (roll the JWT secret or switch to new API keys and disable the legacy service_role key)",
  "secret.supabase_secret_key": "Supabase dashboard → Project Settings → API Keys → delete the secret key and create a new one",
  "secret.stripe_live_secret": "Stripe dashboard → Developers → API keys → Roll key",
  "secret.stripe_test_secret": "Stripe dashboard (test mode) → Developers → API keys → Roll key",
  "secret.stripe_restricted": "Stripe dashboard → Developers → API keys → Restricted keys → Roll key",
  "secret.stripe_webhook_secret": "Stripe dashboard → Developers → Webhooks → your endpoint → Roll secret",
  "secret.anthropic": "Claude Console → Settings → API keys → delete the key and create a new one",
  "secret.openai": "OpenAI platform → API keys → revoke the key and create a new one",
  "secret.github_token": "GitHub → Settings → Developer settings → Personal access tokens → delete the token",
  "secret.private_key": "Generate a new key pair and replace the old public key wherever it is trusted",
  "secret.database_url": "Your database provider's dashboard → reset the database password",
  "secret.aws_access_key": "AWS console → IAM → Users → Security credentials → deactivate and delete the access key",
  "secret.slack_token": "Slack API dashboard → your app → OAuth & Permissions → revoke and reinstall",
  "secret.sendgrid": "SendGrid → Settings → API Keys → delete the key and create a new one",
  "secret.resend": "Resend dashboard → API Keys → delete the key and create a new one",
  "secret.huggingface": "Hugging Face → Settings → Access Tokens → invalidate the token",
  "secret.replicate": "Replicate → Account settings → API tokens → delete the token",
  "secret.groq": "Groq console → API Keys → delete the key and create a new one",
};

function envPrefixHint(stack: string[] = []): string {
  if (stack.includes("Next.js")) return "Remove the NEXT_PUBLIC_ prefix from its environment variable so Next.js stops bundling it.";
  if (stack.includes("Vite") || stack.includes("Lovable") || stack.includes("Bolt")) {
    return "Remove the VITE_ prefix from its environment variable so Vite stops bundling it.";
  }
  return "Make sure its environment variable doesn't use a public prefix like NEXT_PUBLIC_ or VITE_.";
}

function serverHint(stack: string[] = []): string {
  if (stack.includes("Supabase")) return "a Supabase Edge Function or a server API route";
  if (stack.includes("Next.js")) return "a Next.js Route Handler or Server Action";
  return "a server-side API route or serverless function";
}

function secretFix(ctx: FixContext): Fix {
  if (ctx.ruleId === "secret.google_api_key") {
    return {
      summary: "Restrict the key so only your site and the APIs you use can call it.",
      steps: [
        "Open Google Cloud console → APIs & Services → Credentials and find this key.",
        "Under Application restrictions, choose 'Websites' and add only your own domains.",
        "Under API restrictions, allow only the APIs your app actually uses.",
        "If it's a Firebase web key, that's expected to be public. Protect your data with Firebase Security Rules instead.",
      ],
      aiPrompt:
        "My web app ships a Google API key in its client-side JavaScript. Find where it is defined and list which Google APIs the app calls with it, so I can restrict the key to exactly those APIs and to my domains in the Google Cloud console. Don't change any behaviour.",
    };
  }

  const rotate = ROTATE_AT[ctx.ruleId] ?? "the provider's dashboard";
  const where = ctx.locations[0] ?? "my client-side JavaScript";
  const isSupabaseAdmin = ctx.ruleId.startsWith("secret.supabase");

  return {
    summary: "Revoke the key now, then move every use of it to server-side code.",
    steps: [
      `Revoke and reissue the key right away: ${rotate}. Assume it has already been copied.`,
      `Move every call that uses it into ${serverHint(ctx.stack)} that reads the key from a server-only environment variable.`,
      envPrefixHint(ctx.stack),
      isSupabaseAdmin
        ? "In the browser, use only the anon or publishable key, and protect every table with Row Level Security policies."
        : "Have the browser call your server route instead of the provider directly, and check that the user is signed in before it runs.",
      "Redeploy, then scan again to confirm the key is gone from your JavaScript.",
    ],
    aiPrompt: [
      `My deployed app exposes a secret key in its client-side JavaScript (found in ${where}). This is a security incident.`,
      `1. Find every place in this codebase that reads or uses this key${ctx.evidence ? ` (it starts with ${ctx.evidence.split("…")[0]})` : ""}.`,
      `2. Move all of that usage into ${serverHint(ctx.stack)}. Read the key from a server-only environment variable with no public prefix (no NEXT_PUBLIC_ or VITE_).`,
      "3. Change the frontend to call that server route instead, and make the route check that the user is authenticated.",
      isSupabaseAdmin
        ? "4. The frontend must only use the Supabase anon/publishable key. Make sure every table has Row Level Security enabled with sensible policies."
        : "4. Make sure no other secret keys are referenced from frontend code.",
      "Keep the app's behaviour the same otherwise. When you're done, list every file you changed and tell me which environment variables to set on my host.",
    ].join("\n"),
  };
}

const HEADER_PROMPT = (header: string, goal: string) =>
  `Add the HTTP response header ${header} to every page of my app. ${goal} Use the right place for my stack (next.config headers() for Next.js, vercel.json or netlify.toml/_headers for static hosts). Show me the exact change and don't break anything that currently works.`;

const STATIC_FIXES: Record<string, Fix> = {
  "header.missing_csp": {
    summary: "Add a Content-Security-Policy that only allows scripts from your own site and the services you use.",
    steps: [
      "List the third-party scripts, styles, fonts and APIs your app loads (analytics, Stripe, Supabase, fonts).",
      "Start with: default-src 'self'; then add only those domains to script-src, connect-src, img-src and style-src.",
      "Ship it first as Content-Security-Policy-Report-Only and check the browser console for anything it would block.",
      "When the console is clean, switch to the enforcing Content-Security-Policy header.",
    ],
    aiPrompt: HEADER_PROMPT(
      "Content-Security-Policy",
      "Work out which external domains the app loads scripts, styles, images, fonts and API calls from, and build a policy that allows only 'self' plus those. Start in Report-Only mode and explain how to switch to enforcing.",
    ),
  },
  "header.missing_hsts": {
    summary: "Tell browsers to always use HTTPS for your domain.",
    steps: [
      "Add the header: Strict-Transport-Security: max-age=63072000; includeSubDomains",
      "Confirm every subdomain works over HTTPS before using includeSubDomains.",
      "Most hosts (Vercel, Netlify, Cloudflare) can add it from their dashboard or config file.",
    ],
    aiPrompt: HEADER_PROMPT("Strict-Transport-Security: max-age=63072000; includeSubDomains", ""),
  },
  "header.missing_frame_protection": {
    summary: "Stop other sites from loading yours in a frame.",
    steps: [
      "Add: Content-Security-Policy: frame-ancestors 'none' (or 'self' if you embed your own pages).",
      "For older browsers also add: X-Frame-Options: DENY",
    ],
    aiPrompt: HEADER_PROMPT(
      "X-Frame-Options: DENY and Content-Security-Policy: frame-ancestors 'none'",
      "If a CSP already exists, add the frame-ancestors directive to it instead of creating a second policy.",
    ),
  },
  "header.missing_nosniff": {
    summary: "Stop browsers from guessing file types.",
    steps: ["Add the header: X-Content-Type-Options: nosniff"],
    aiPrompt: HEADER_PROMPT("X-Content-Type-Options: nosniff", ""),
  },
  "header.missing_referrer_policy": {
    summary: "Limit what URL information is shared with other sites.",
    steps: ["Add the header: Referrer-Policy: strict-origin-when-cross-origin"],
    aiPrompt: HEADER_PROMPT("Referrer-Policy: strict-origin-when-cross-origin", ""),
  },
  "header.missing_permissions_policy": {
    summary: "Switch off browser features your app doesn't use.",
    steps: [
      "Add, for example: Permissions-Policy: camera=(), microphone=(), geolocation=()",
      "Leave out any feature your app really needs.",
    ],
    aiPrompt: HEADER_PROMPT(
      "Permissions-Policy",
      "Check whether the app uses the camera, microphone, geolocation or payment APIs, and disable every feature it doesn't use.",
    ),
  },
  "header.x_powered_by": {
    summary: "Stop advertising your server technology.",
    steps: [
      "Next.js: set poweredByHeader: false in next.config.",
      "Express: call app.disable('x-powered-by').",
      "Other servers: remove the X-Powered-By header in the server or host config.",
    ],
    aiPrompt: "Remove the X-Powered-By response header from my app (for Next.js set poweredByHeader: false; for Express use app.disable('x-powered-by')). Show the exact change.",
  },
  "header.cors_wildcard": {
    summary: "Only allow your own domains to read your responses.",
    steps: [
      "Replace Access-Control-Allow-Origin: * with the exact origins that need access.",
      "Never combine a wildcard origin with Access-Control-Allow-Credentials: true.",
      "Keep * only on endpoints that serve truly public data.",
    ],
    aiPrompt: "My app sends Access-Control-Allow-Origin: *. Find where CORS is configured and change it to allow only my own frontend origins (read them from an environment variable). Keep the wildcard only on endpoints that return fully public data, and never with credentials.",
  },
  "cookie.missing_secure": {
    summary: "Mark every cookie as Secure.",
    steps: [
      "Add the Secure attribute wherever cookies are set (server code, auth library or framework config).",
      "Most auth libraries have a 'secure cookies in production' option. Turn it on.",
    ],
    aiPrompt: "Find everywhere my app sets cookies and make sure each one has the Secure attribute in production. Show the changes.",
  },
  "cookie.missing_httponly": {
    summary: "Make session cookies unreadable from JavaScript.",
    steps: [
      "Set the HttpOnly attribute on every cookie that holds a session or token.",
      "If frontend code reads the token from the cookie today, have it call a server route instead.",
    ],
    aiPrompt: "Find the cookies that store sessions or auth tokens in my app and set HttpOnly on them. If any frontend code reads those cookies directly, refactor it to get what it needs from a server route instead. List the files changed.",
  },
  "cookie.missing_samesite": {
    summary: "Give every cookie a SameSite setting.",
    steps: [
      "Use SameSite=Lax for most cookies, including sessions.",
      "Use SameSite=Strict for sensitive cookies that are never needed on links from other sites.",
      "Only use SameSite=None (with Secure) for cookies that really must work across sites.",
    ],
    aiPrompt: "Find everywhere my app sets cookies and add SameSite=Lax (or Strict where it's safe). Explain any cookie that needs SameSite=None and why.",
  },
  "transport.no_https": {
    summary: "Serve the whole site over HTTPS.",
    steps: [
      "Turn on HTTPS at your host or CDN. Vercel, Netlify and Cloudflare do it free and automatically.",
      "Redirect every http:// request to https://.",
      "Then add the Strict-Transport-Security header.",
    ],
    aiPrompt: "My site is served over plain HTTP. Tell me how to enable HTTPS on my current host, redirect all HTTP traffic to HTTPS, and add a Strict-Transport-Security header.",
  },
  "transport.no_https_redirect": {
    summary: "Redirect all HTTP traffic to HTTPS.",
    steps: [
      "Turn on 'Always use HTTPS' or 'Force HTTPS' in your host or CDN settings.",
      "Use a permanent redirect (301 or 308) for every http:// URL.",
    ],
    aiPrompt: "Make my site permanently redirect (301/308) every http:// request to the https:// version. Use the setting or config file for my host.",
  },
  "exposure.source_maps": {
    summary: "Stop publishing source maps in production.",
    steps: [
      "Next.js: make sure productionBrowserSourceMaps is false (the default).",
      "Vite: set build.sourcemap to false, or 'hidden' if you upload maps to an error tracker.",
      "If you use Sentry or similar, upload source maps to it privately instead of serving them.",
    ],
    aiPrompt: "My production build serves public JavaScript source maps (.map files). Change the build config so production builds don't publish them (Next.js productionBrowserSourceMaps: false, Vite build.sourcemap: false or 'hidden'). If error tracking needs them, upload them privately instead.",
  },
  "platform.supabase_detected": {
    summary: "Enable Row Level Security on every table and add policies.",
    steps: [
      "Supabase dashboard → Table Editor: check that every table shows 'RLS enabled'.",
      "For each table, add policies so users can only read and change their own rows (for example, user_id = auth.uid()).",
      "Run the Security Advisor (Database → Advisors) and fix everything it flags.",
      "Test it: sign in as one user and confirm you can't read another user's data.",
    ],
    aiPrompt: "My app uses Supabase from the browser. Write a SQL migration that enables Row Level Security on every table in the public schema and adds policies so each user can only select, insert, update and delete their own rows (based on auth.uid()). Point out any table that needs to be public and explain the policy you chose for it.",
  },
  "database.schema_public": {
    summary: "Stop anonymous visitors from listing your tables and columns.",
    steps: [
      "Supabase dashboard → Project Settings → Data API: remove schemas you don't query from the browser from 'Exposed schemas'.",
      "Revoke access to tables the browser never needs: revoke all on public.<table> from anon;",
      "Keep server-only tables in a separate schema that isn't exposed through the API.",
    ],
    aiPrompt: "My Supabase project's API schema is publicly listable with the anon key. Help me reduce what's exposed: move server-only tables to a private schema that isn't in the Data API's exposed schemas, and revoke anon access to tables the browser doesn't query. List which of my tables need to stay exposed and why.",
  },
  "platform.firebase_detected": {
    summary: "Lock down your Firebase Security Rules.",
    steps: [
      "Firebase console → Firestore → Rules: make sure no rule says 'allow read, write: if true'.",
      "Require request.auth != null and match documents to the signed-in user's uid.",
      "Do the same for Storage rules, then test with the Rules Playground.",
    ],
    aiPrompt: "My app uses Firebase from the browser. Review my Firestore and Storage security rules and rewrite them so only signed-in users can access their own documents and files. Flag any rule that allows public read or write.",
  },
};

/** Table name from a deep-check location like https://ref.supabase.co/rest/v1/tasks. */
function tableFromLocation(locations: string[]): string {
  const name = locations[0]?.split("/rest/v1/")[1] ?? "";
  return /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name) ? name : "your_table";
}

function tableFix(ctx: FixContext): Fix {
  const table = tableFromLocation(ctx.locations);
  const sql = [
    `alter table public.${table} enable row level security;`,
    ``,
    `-- Then allow each signed-in user to read only their own rows (adjust user_id to your column):`,
    `create policy "Users read their own ${table}" on public.${table}`,
    `  for select to authenticated using ((select auth.uid()) = user_id);`,
  ].join("\n");
  return {
    summary: `Turn on Row Level Security for "${table}" and only let users read their own rows.`,
    steps: [
      `Supabase dashboard → Table Editor → ${table}: if it says "RLS disabled", enable it. With RLS on and no policies, nobody can read it through the API.`,
      `If RLS is already on, open Authentication → Policies and remove any policy on ${table} that uses "true" for the anon or public role.`,
      `Add the policies your app needs, for example:\n${sql}`,
      "If the table really is meant to be public, make sure it has no personal or secret columns, and move those to a separate private table.",
      "Run the deep check again to confirm the table is no longer readable.",
    ],
    aiPrompt: `My Supabase table public.${table} can be read by anyone using the public anon key. Write a SQL migration that enables Row Level Security on it and adds policies so signed-in users can only select, insert, update and delete their own rows (based on auth.uid() and the table's owner column). If some rows must stay public, add a narrow read-only policy for just those and explain why.`,
  };
}

/** Returns the fix guide for a finding. Every rule the scanner emits has one. */
export function getFix(ctx: FixContext): Fix {
  if (ctx.ruleId.startsWith("secret.")) return secretFix(ctx);
  if (ctx.ruleId === "database.table_readable") return tableFix(ctx);
  return (
    STATIC_FIXES[ctx.ruleId] ?? {
      summary: "Review this issue and fix it in your app's configuration.",
      steps: ["Check the description above and apply the fix in your code or hosting settings."],
      aiPrompt: "Help me fix this security issue in my web app and explain the change.",
    }
  );
}
