"use server";

import { redirect } from "next/navigation";
import { trackServer } from "@/lib/analytics-server";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { MAX_PASSWORD_LENGTH, passwordProblem } from "@/lib/password";
import { getCurrentUser, supabaseServer } from "@/lib/supabase/server";

export type AuthState = { error: string } | { redirectTo: string } | undefined;
export type ResetRequestState = { error: string } | { sent: true } | undefined;

/** Only same-site relative paths, so `next` can't send users to another site. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

const Credentials = z.object({
  mode: z.enum(["signin", "signup"]),
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(MAX_PASSWORD_LENGTH, "That password is too long."),
});

function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return "Wrong email or password.";
  if (/already registered|already exists/i.test(message)) return "An account with this email already exists. Sign in instead.";
  if (/email rate limit/i.test(message)) {
    return "We can't send more confirmation emails right now. Please try again in an hour.";
  }
  if (/email not confirmed/i.test(message)) return "Confirm your email first. Check your inbox for the link.";
  if (/rate limit/i.test(message)) return "Too many attempts. Wait a minute and try again.";
  return message;
}

/**
 * Signs in or signs up with email and password. Returns where to go next;
 * the form does a full navigation there, because `next` can be a route
 * handler (e.g. continuing to Stripe checkout) rather than a page.
 */
export async function authenticate(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = Credentials.safeParse({
    mode: formData.get("mode"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const { mode, email, password } = parsed.data;
  const supabase = await supabaseServer();

  if (mode === "signup") {
    // Strength is checked on sign-up only, so existing users are never locked out by new rules.
    const problem = passwordProblem(password, email);
    if (problem) return { error: problem };
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: friendly(error.message) };
    if (data.user) {
      const next = String(formData.get("next") ?? "");
      await trackServer(data.user.id, "signed_up", { during_checkout: next.startsWith("/api/checkout") });
    }
    if (!data.session) return { error: "Check your inbox to confirm your email, then sign in." };
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: friendly(error.message) };
  }

  return { redirectTo: safeNext(formData.get("next")) };
}

/**
 * Emails a password reset link. Always reports success for a valid address, so
 * the form can't be used to find out who has an account.
 */
export async function requestPasswordReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const parsed = z.email("Enter a valid email address.").safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter a valid email address." };

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    // The configured app URL, never the request's Host header, so the link can't point elsewhere.
    redirectTo: `${publicEnv.appUrl}/auth/callback?next=/reset-password`,
  });
  if (error && /rate limit/i.test(error.message)) {
    return { error: "We can't send more emails right now. Please try again in an hour." };
  }
  if (error) console.error("password reset email failed", error.message);
  return { sent: true };
}

/** Sets a new password for the user signed in by the reset link. */
export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };

  const password = formData.get("password");
  if (typeof password !== "string") return { error: "Enter a new password." };
  const problem = passwordProblem(password, user.email);
  if (problem) return { error: problem };

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/different from the old/i.test(error.message)) return { error: "Choose a password you haven't used here before." };
    return { error: friendly(error.message) };
  }
  return { redirectTo: "/account?password=updated" };
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}
