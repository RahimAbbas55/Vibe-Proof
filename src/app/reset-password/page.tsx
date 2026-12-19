import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** The reset link signs the user in via /auth/callback, so a session is required here. */
async function ResetPasswordContent() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">This link has expired</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Reset links work once and expire after an hour. Request a new one and use it from the same browser.
        </p>
        <Link
          href="/forgot-password"
          className="mt-6 inline-block text-sm font-medium text-emerald-400 underline-offset-4 hover:underline"
        >
          Send a new reset link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm email={user.email} />;
}

export default function ResetPasswordPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-5 pt-20 pb-16">
      <Suspense fallback={<div className="h-64 w-full max-w-sm animate-pulse rounded-xl bg-muted/40" />}>
        <ResetPasswordContent />
      </Suspense>
    </main>
  );
}
