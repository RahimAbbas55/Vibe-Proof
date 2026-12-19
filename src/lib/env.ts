/**
 * Environment access in one place, with clear errors when something is missing.
 *
 * NEXT_PUBLIC_ variables must be read with literal `process.env.NAME` so Next.js
 * can inline them into the browser bundle. Everything else is server-only.
 */

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Add it to .env.local (see .env.example).`);
  }
  return value;
}

/** Safe to use in the browser. */
export const publicEnv = {
  get appUrl() {
    return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  },
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabaseAnonKey() {
    return required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  },
  get posthogKey() {
    return process.env.NEXT_PUBLIC_POSTHOG_KEY;
  },
  get posthogHost() {
    return process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
  },
};

/** Server-only secrets. Importing these into client code fails at runtime by design. */
export const serverEnv = {
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY);
  },
  get stripeSecretKey() {
    return required("STRIPE_SECRET_KEY", process.env.STRIPE_SECRET_KEY);
  },
  get stripeWebhookSecret() {
    return required("STRIPE_WEBHOOK_SECRET", process.env.STRIPE_WEBHOOK_SECRET);
  },
  get stripePriceReport() {
    return required("STRIPE_PRICE_REPORT", process.env.STRIPE_PRICE_REPORT);
  },
  get stripePricePro() {
    return required("STRIPE_PRICE_PRO", process.env.STRIPE_PRICE_PRO);
  },
  /** Salt for hashing visitor IPs (rate limiting). Falls back to the service role key. */
  get ipHashSalt() {
    return process.env.IP_HASH_SALT ?? serverEnv.supabaseServiceRoleKey;
  },
};

/** Private addresses are only scannable in local development (so the demo works on localhost). */
export const allowPrivateTargets = process.env.NODE_ENV === "development";
