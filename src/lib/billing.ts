import "server-only";
import type Stripe from "stripe";
import { isUuid, markScanUnlocked } from "@/lib/scans";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Subscription states that still give Pro access. past_due keeps access while Stripe retries the card. */
const ACTIVE_STATUSES = new Set<Stripe.Subscription.Status>(["active", "trialing", "past_due"]);

export interface Profile {
  id: string;
  email: string | null;
  plan: "free" | "pro";
  stripe_customer_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
  cancel_at: string | null;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabaseAdmin()
    .from("profiles")
    .select("id, email, plan, stripe_customer_id, subscription_status, current_period_end, cancel_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load profile: ${error.message}`);
  return (data as Profile | null) ?? null;
}

/** Returns the user's Stripe customer, creating it (and the profile row, if missing) on first purchase. */
export async function getOrCreateCustomer(user: { id: string; email: string | null }): Promise<string> {
  const profile = await getProfile(user.id);
  if (profile?.stripe_customer_id) return profile.stripe_customer_id;

  const customer = await stripe().customers.create({
    email: user.email ?? undefined,
    metadata: { userId: user.id },
  });

  const { error } = await supabaseAdmin()
    .from("profiles")
    .upsert({ id: user.id, email: user.email, stripe_customer_id: customer.id }, { onConflict: "id" });
  if (error) throw new Error(`Failed to save Stripe customer: ${error.message}`);
  return customer.id;
}

/** Copies a subscription's state onto the matching profile. Safe to call any number of times. */
export async function syncSubscription(subscription: Stripe.Subscription): Promise<void> {
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const periodEnd = subscription.items.data[0]?.current_period_end;
  const active = ACTIVE_STATUSES.has(subscription.status);
  // The portal can schedule a cancellation either way: a cancel_at date, or cancel_at_period_end.
  const cancelAt = subscription.cancel_at ?? (subscription.cancel_at_period_end ? periodEnd : null);
  const toIso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

  const update = {
    plan: active ? "pro" : "free",
    stripe_subscription_id: subscription.id,
    subscription_status: subscription.status,
    current_period_end: toIso(periodEnd),
    cancel_at: active ? toIso(cancelAt) : null,
  };

  const admin = supabaseAdmin();
  const { data, error } = await admin.from("profiles").update(update).eq("stripe_customer_id", customerId).select("id");
  if (error) throw new Error(`Failed to sync subscription: ${error.message}`);

  // Fallback: link by the userId we put in the subscription metadata.
  const userId = subscription.metadata?.userId;
  if ((data ?? []).length === 0 && isUuid(userId)) {
    const { error: linkError } = await admin
      .from("profiles")
      .update({ ...update, stripe_customer_id: customerId })
      .eq("id", userId);
    if (linkError) throw new Error(`Failed to link subscription: ${linkError.message}`);
  }
}

/**
 * Grants what a completed Checkout Session paid for. Called from the webhook
 * and, as a fallback, when the buyer lands back on the success page before
 * the webhook arrives. Idempotent.
 */
export async function fulfillCheckoutSession(session: Stripe.Checkout.Session): Promise<void> {
  if (session.status !== "complete") return;
  const kind = session.metadata?.kind;
  const userId = isUuid(session.metadata?.userId) ? session.metadata.userId : null;

  if (kind === "report") {
    if (session.payment_status !== "paid") return;
    const scanId = session.metadata?.scanId;
    if (isUuid(scanId)) await markScanUnlocked(scanId, userId, session.id);
    return;
  }

  if (kind === "pro" && session.subscription) {
    const subscription =
      typeof session.subscription === "string"
        ? await stripe().subscriptions.retrieve(session.subscription)
        : session.subscription;
    await syncSubscription(subscription);
  }
}

/** Success-page fallback: looks the session up by id and fulfils it. */
export async function fulfillCheckoutSessionById(sessionId: string): Promise<void> {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  await fulfillCheckoutSession(session);
}
