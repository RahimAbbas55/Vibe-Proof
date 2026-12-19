import type { RawFinding, Severity, SourceFile } from "../types";

/**
 * Finds API keys and other secrets that were shipped to the browser.
 * Anything in client-side JavaScript is public: anyone can open DevTools and copy it.
 */

interface SecretRule {
  ruleId: string;
  provider: string;
  title: string;
  severity: Severity;
  pattern: RegExp;
  description: string;
  /** Return false to ignore a match (e.g. a JWT that isn't a service key). */
  accept?: (match: string) => boolean;
}

/** Decodes a JWT payload without verifying it. Returns null if it isn't a JWT. */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    const payload: unknown = JSON.parse(json);
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const SECRET_RULES: SecretRule[] = [
  {
    ruleId: "secret.supabase_service_role",
    provider: "Supabase",
    title: "Supabase service_role key exposed",
    severity: "critical",
    pattern: /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
    accept: (token) => decodeJwtPayload(token)?.role === "service_role",
    description:
      "The service_role key bypasses Row Level Security. Anyone who copies it from your JavaScript can read, change or delete every row in your database and manage your users.",
  },
  {
    ruleId: "secret.supabase_secret_key",
    provider: "Supabase",
    title: "Supabase secret key exposed",
    severity: "critical",
    pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}/g,
    description:
      "Supabase secret keys have full access to your project and bypass Row Level Security. They must only be used on a server.",
  },
  {
    ruleId: "secret.stripe_live_secret",
    provider: "Stripe",
    title: "Stripe live secret key exposed",
    severity: "critical",
    pattern: /\bsk_live_[0-9A-Za-z]{16,}/g,
    description:
      "This key can create charges, issue refunds, read customer data and move money in your live Stripe account.",
  },
  {
    ruleId: "secret.stripe_restricted",
    provider: "Stripe",
    title: "Stripe restricted key exposed",
    severity: "high",
    pattern: /\brk_(?:live|test)_[0-9A-Za-z]{16,}/g,
    description:
      "Restricted keys have limited permissions, but anything they can do, anyone who copies them can do too.",
  },
  {
    ruleId: "secret.stripe_test_secret",
    provider: "Stripe",
    title: "Stripe test secret key exposed",
    severity: "medium",
    pattern: /\bsk_test_[0-9A-Za-z]{16,}/g,
    description:
      "Test keys can't move real money, but they expose your test data and usually mean the live key is handled the same way once you launch.",
  },
  {
    ruleId: "secret.stripe_webhook_secret",
    provider: "Stripe",
    title: "Stripe webhook signing secret exposed",
    severity: "high",
    pattern: /\bwhsec_[0-9A-Za-z]{24,}/g,
    description:
      "With the signing secret, an attacker can forge webhook events, for example faking a successful payment to unlock paid features.",
  },
  {
    ruleId: "secret.anthropic",
    provider: "Anthropic",
    title: "Anthropic API key exposed",
    severity: "critical",
    pattern: /\bsk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{20,}/g,
    description: "Anyone can use this key to run Claude requests billed to your account.",
  },
  {
    ruleId: "secret.openai",
    provider: "OpenAI",
    title: "OpenAI API key exposed",
    severity: "critical",
    pattern: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g,
    description: "Anyone can use this key to run OpenAI requests billed to your account.",
  },
  {
    ruleId: "secret.github_token",
    provider: "GitHub",
    title: "GitHub token exposed",
    severity: "critical",
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/g,
    description:
      "A GitHub token can give access to your repositories, including private code and the secrets inside it.",
  },
  {
    ruleId: "secret.private_key",
    provider: "Private key",
    title: "Private key exposed",
    severity: "critical",
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g,
    description: "A private key in public JavaScript lets anyone impersonate your server or decrypt your data.",
  },
  {
    ruleId: "secret.database_url",
    provider: "Database",
    title: "Database connection string with password exposed",
    severity: "critical",
    pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s:"'`/@]+:[^\s"'`@]+@[^\s"'`/]+/g,
    description:
      "This connection string includes the database password. Anyone can connect to your database directly, skipping all of your app's checks.",
  },
  {
    ruleId: "secret.aws_access_key",
    provider: "AWS",
    title: "AWS access key exposed",
    severity: "high",
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    description:
      "An AWS access key ID in client code usually means the matching secret key is nearby. Together they give access to your AWS account.",
  },
  {
    ruleId: "secret.slack_token",
    provider: "Slack",
    title: "Slack token exposed",
    severity: "high",
    pattern: /\bxox[abprs]-[0-9A-Za-z-]{20,}/g,
    description: "A Slack token can read and post messages in your workspace.",
  },
  {
    ruleId: "secret.sendgrid",
    provider: "SendGrid",
    title: "SendGrid API key exposed",
    severity: "high",
    pattern: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/g,
    description: "Anyone can send email from your domain with this key, which is a gift to phishers.",
  },
  {
    ruleId: "secret.resend",
    provider: "Resend",
    title: "Resend API key exposed",
    severity: "high",
    pattern: /\bre_[A-Za-z0-9]{8,12}_[A-Za-z0-9]{20,}\b/g,
    description: "Anyone can send email from your domain with this key, which is a gift to phishers.",
  },
  {
    ruleId: "secret.huggingface",
    provider: "Hugging Face",
    title: "Hugging Face token exposed",
    severity: "high",
    pattern: /\bhf_[A-Za-z0-9]{34,}\b/g,
    description: "This token can use paid inference and access your private models and datasets.",
  },
  {
    ruleId: "secret.replicate",
    provider: "Replicate",
    title: "Replicate API token exposed",
    severity: "high",
    pattern: /\br8_[A-Za-z0-9]{37,}\b/g,
    description: "Anyone can run models billed to your Replicate account with this token.",
  },
  {
    ruleId: "secret.groq",
    provider: "Groq",
    title: "Groq API key exposed",
    severity: "high",
    pattern: /\bgsk_[A-Za-z0-9]{48,}\b/g,
    description: "Anyone can run requests billed to your Groq account with this key.",
  },
  {
    ruleId: "secret.google_api_key",
    provider: "Google",
    title: "Google API key found",
    severity: "low",
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    description:
      "Some Google keys (like Firebase web keys) are meant to be public, but an unrestricted key can be used by others for paid APIs like Maps, billed to you.",
  },
];

/** Obvious placeholders like "sk_live_xxxxxxxx" or "YOUR_KEY_HERE". */
function isPlaceholder(value: string): boolean {
  if (/x{6,}|\*{3,}|your[_-]?|example|placeholder|dummy|redacted|<|>/i.test(value)) return true;
  // Real keys are random; very few distinct characters means it's filler.
  const body = value.replace(/^[a-z]+[_-](?:live_|test_)?/i, "");
  return body.length >= 16 && new Set(body).size < 8;
}

/** Shows enough of a secret to recognise it without leaking it. */
export function maskSecret(value: string): string {
  if (value.startsWith("-----BEGIN")) return value;
  if (value.includes("://")) return value.replace(/:\/\/([^:]+):[^@]+@/, "://$1:••••••@");
  if (value.length <= 12) return `${value.slice(0, 4)}…`;
  return `${value.slice(0, 10)}…${value.slice(-4)}`;
}

/** Scans every source file for secrets. One finding per distinct secret, listing every file it appears in. */
export function detectSecrets(files: SourceFile[]): RawFinding[] {
  const found = new Map<string, RawFinding>();

  for (const rule of SECRET_RULES) {
    for (const file of files) {
      for (const match of file.content.matchAll(rule.pattern)) {
        const value = match[0];
        if (isPlaceholder(value)) continue;
        if (rule.accept && !rule.accept(value)) continue;

        const key = `${rule.ruleId}|${value}`;
        const existing = found.get(key);
        if (existing) {
          if (!existing.locations.includes(file.url)) existing.locations.push(file.url);
          continue;
        }
        found.set(key, {
          ruleId: rule.ruleId,
          title: rule.title,
          severity: rule.severity,
          category: "secrets",
          description: rule.description,
          evidence: maskSecret(value),
          locations: [file.url],
        });
      }
    }
  }

  return [...found.values()];
}
