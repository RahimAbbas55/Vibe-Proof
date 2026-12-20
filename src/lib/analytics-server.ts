import "server-only";
import { PostHog } from "posthog-node";
import { publicEnv } from "@/lib/env";

/**
 * Server-side events, for things only the server knows for certain: a payment
 * Stripe confirmed, a deep scan that ran. Does nothing until
 * NEXT_PUBLIC_POSTHOG_KEY is set, and never throws: analytics must not break a
 * payment or a scan.
 */

export type ServerEvent =
  | "signed_up"
  | "purchase_completed"
  | "subscription_cancel_scheduled"
  | "subscription_ended"
  | "deep_scan_site_added"
  | "deep_scan_site_verified"
  | "deep_scan_completed";

let client: PostHog | null | undefined;

function getClient(): PostHog | null {
  if (client !== undefined) return client;
  const key = publicEnv.posthogKey;
  client = key ? new PostHog(key, { host: publicEnv.posthogHost, flushAt: 1, flushInterval: 0 }) : null;
  return client;
}

/** Sends one event and waits for it, so a serverless function doesn't exit before it's delivered. */
export async function trackServer(
  distinctId: string,
  event: ServerEvent,
  properties: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  const posthog = getClient();
  if (!posthog) return;
  try {
    await posthog.captureImmediate({ distinctId, event, properties: { ...properties, source: "server" } });
  } catch (err) {
    console.error(`analytics: failed to send ${event}`, err);
  }
}
