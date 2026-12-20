import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { trackServer } from "@/lib/analytics-server";
import { fulfillCheckoutSession, syncSubscription } from "@/lib/billing";
import { serverEnv } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/stripe/webhook
 *
 * 1. Verifies Stripe's signature on the raw body, so nobody can fake a payment.
 * 2. Records the event id; a retry of an event already handled is skipped.
 * 3. Grants or removes access. Every handler is idempotent anyway.
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await request.text(), signature, serverEnv.stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { error: insertError } = await admin.from("stripe_events").insert({ id: event.id, type: event.type });
  if (insertError) {
    if (insertError.code === "23505") return NextResponse.json({ received: true, duplicate: true });
    console.error("webhook: failed to record event", insertError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await fulfillCheckoutSession(event.data.object);
        await trackPurchase(event.data.object);
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
        await trackSubscriptionChange(event);
        break;
      case "invoice.payment_failed":
        // Access follows the subscription status (past_due → canceled), which
        // arrives as customer.subscription.updated. Nothing extra to do here.
        break;
      default:
        break;
    }
  } catch (err) {
    console.error(`webhook: failed to handle ${event.type}`, err);
    // Forget the event so Stripe's retry gets processed.
    await admin.from("stripe_events").delete().eq("id", event.id);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

/**
 * Funnel analytics. Sent here because the event id was just recorded, so a retried
 * webhook never counts a payment twice.
 */
async function trackPurchase(session: Stripe.Checkout.Session): Promise<void> {
  const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
  if (session.status !== "complete" || !paid) return;
  await trackServer(session.metadata?.userId || session.id, "purchase_completed", {
    plan: session.metadata?.kind === "pro" ? "pro" : "report",
    amount: (session.amount_total ?? 0) / 100,
    currency: session.currency ?? null,
    livemode: session.livemode,
  });
}

async function trackSubscriptionChange(event: Stripe.Event): Promise<void> {
  if (event.type !== "customer.subscription.updated" && event.type !== "customer.subscription.deleted") return;
  const subscription = event.data.object as Stripe.Subscription;
  const userId = subscription.metadata?.userId;
  if (!userId) return;

  if (event.type === "customer.subscription.deleted") {
    await trackServer(userId, "subscription_ended", { status: subscription.status });
    return;
  }
  // Only when cancellation was just switched on, not on every later update.
  const previous = (event.data.previous_attributes ?? {}) as Partial<Stripe.Subscription>;
  const cancelling = subscription.cancel_at_period_end || subscription.cancel_at !== null;
  const wasCancelling = previous.cancel_at_period_end === true || (previous.cancel_at ?? null) !== null;
  const changed = "cancel_at_period_end" in previous || "cancel_at" in previous;
  if (cancelling && changed && !wasCancelling) {
    await trackServer(userId, "subscription_cancel_scheduled", {
      ends_at: subscription.cancel_at ? new Date(subscription.cancel_at * 1000).toISOString() : null,
    });
  }
}
