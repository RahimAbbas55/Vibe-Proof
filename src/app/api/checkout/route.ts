import { NextResponse, type NextRequest } from "next/server";
import { getOrCreateCustomer } from "@/lib/billing";
import { canViewFullReport, getViewer } from "@/lib/entitlements";
import { getScanRow, isUuid } from "@/lib/scans";
import { priceFor, stripe, type Plan } from "@/lib/stripe";

/**
 * Starts Stripe Checkout.
 *
 * POST: the paywall's forms (plan, scanId).
 * GET:  the same, used to continue after sign-in (/login?next=/api/checkout?...).
 *
 * Not signed in → sign-in page, then straight back here.
 * Already entitled → back to the report, nothing to buy.
 */
async function startCheckout(request: NextRequest, planInput: unknown, scanIdInput: unknown) {
  const origin = request.nextUrl.origin;
  const plan: Plan | null = planInput === "report" || planInput === "pro" ? planInput : null;
  const scanId = isUuid(scanIdInput) ? scanIdInput : null;

  if (!plan || (plan === "report" && !scanId)) {
    return NextResponse.json({ error: { code: "bad_request", message: "Choose a plan." } }, { status: 400 });
  }

  const reportUrl = scanId ? `${origin}/scan/${scanId}` : `${origin}/account`;

  const viewer = await getViewer();
  if (!viewer) {
    const resume = `/api/checkout?plan=${plan}${scanId ? `&scanId=${scanId}` : ""}`;
    return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent(resume)}`, 303);
  }

  if (plan === "pro" && viewer.isPro) return NextResponse.redirect(reportUrl, 303);

  if (scanId) {
    const scan = await getScanRow(scanId);
    if (!scan) return NextResponse.json({ error: { code: "not_found", message: "Report not found." } }, { status: 404 });
    if (plan === "report" && canViewFullReport(scan, viewer)) return NextResponse.redirect(reportUrl, 303);
  }

  const customer = await getOrCreateCustomer({ id: viewer.userId, email: viewer.email });
  const metadata = { kind: plan, userId: viewer.userId, ...(scanId ? { scanId } : {}) };
  const returnTo = scanId ? `${origin}/scan/${scanId}` : `${origin}/account`;

  const session = await stripe().checkout.sessions.create({
    mode: plan === "pro" ? "subscription" : "payment",
    customer,
    client_reference_id: viewer.userId,
    line_items: [{ price: priceFor(plan), quantity: 1 }],
    metadata,
    ...(plan === "pro" ? { subscription_data: { metadata } } : {}),
    allow_promotion_codes: true,
    success_url: `${returnTo}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: returnTo,
  });

  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return NextResponse.redirect(session.url, 303);
}

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  return startCheckout(request, form?.get("plan"), form?.get("scanId"));
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  return startCheckout(request, params.get("plan"), params.get("scanId"));
}
