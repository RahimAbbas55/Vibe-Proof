import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/billing";
import { stripe } from "@/lib/stripe";
import { getCurrentUser } from "@/lib/supabase/server";

/** POST /api/portal: opens the Stripe customer portal to manage or cancel Pro. */
export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${origin}/login?next=/account`, 303);

  const profile = await getProfile(user.id);
  if (!profile?.stripe_customer_id) return NextResponse.redirect(`${origin}/account`, 303);

  const session = await stripe().billingPortal.sessions.create({
    customer: profile.stripe_customer_id,
    return_url: `${origin}/account`,
  });
  return NextResponse.redirect(session.url, 303);
}

/** A reload or back-button visit lands here as GET: send it to the account page instead of an error. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(`${request.nextUrl.origin}/account`, 303);
}
