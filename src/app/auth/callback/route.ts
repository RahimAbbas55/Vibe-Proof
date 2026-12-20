import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

const OTP_TYPES = new Set<EmailOtpType>(["recovery", "signup", "invite", "magiclink", "email_change", "email"]);

/** Same-site relative paths only, so the link can't redirect anywhere else. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/dashboard";
}

/**
 * Landing point for links in Supabase emails (password reset for now).
 * Supports both forms Supabase sends: a PKCE `code`, or a `token_hash` with
 * its `type`. On success the user is signed in and sent to `next`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await supabaseServer();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  }

  if (!ok) return NextResponse.redirect(new URL("/forgot-password?expired=1", origin), 303);
  return NextResponse.redirect(new URL(next, origin), 303);
}
