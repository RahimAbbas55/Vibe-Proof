import posthog from "posthog-js";

/**
 * Browser events for the funnel:
 * $pageview → scan_started → scan_completed → report_viewed → paywall_viewed
 * → checkout_started → purchase_completed (sent by the server once Stripe confirms).
 */
export type ClientEvent =
  | "scan_started"
  | "scan_completed"
  | "scan_failed"
  | "report_viewed"
  | "paywall_viewed"
  | "checkout_started"
  | "billing_portal_opened"
  | "locked_feature_clicked"
  | "fix_prompt_copied";

export type EventProps = Record<string, string | number | boolean | null | undefined>;

/** Safe to call anywhere: does nothing on the server or when PostHog isn't configured. */
export function track(event: ClientEvent, properties: EventProps = {}): void {
  if (typeof window === "undefined" || !posthog.__loaded) return;
  posthog.capture(event, properties);
}

export function identify(userId: string, properties: EventProps): void {
  if (typeof window === "undefined" || !posthog.__loaded) return;
  if (posthog.get_distinct_id() !== userId) posthog.identify(userId, properties);
  else posthog.setPersonProperties(properties);
}

export function resetAnalytics(): void {
  if (typeof window === "undefined" || !posthog.__loaded) return;
  posthog.reset();
}
