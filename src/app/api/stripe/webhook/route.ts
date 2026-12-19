import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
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
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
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
