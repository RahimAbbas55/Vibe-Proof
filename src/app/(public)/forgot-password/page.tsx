import { Suspense } from "react";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-5 pt-20 pb-16">
      <Suspense fallback={<div className="h-64 w-full max-w-sm animate-pulse rounded-xl bg-muted/40" />}>
        <ForgotPasswordForm />
      </Suspense>
    </main>
  );
}
