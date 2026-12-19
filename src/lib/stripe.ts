import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/lib/env";

let client: Stripe | null = null;

/** Server-side Stripe client, pinned to the SDK's API version. */
export function stripe(): Stripe {
  client ??= new Stripe(serverEnv.stripeSecretKey, {
    appInfo: { name: "Vibeproof" },
    maxNetworkRetries: 2,
  });
  return client;
}

export type Plan = "report" | "pro";

export function priceFor(plan: Plan): string {
  return plan === "pro" ? serverEnv.stripePricePro : serverEnv.stripePriceReport;
}
