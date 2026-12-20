import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-5 pt-20 pb-16">
      <Suspense fallback={<div className="h-80 w-full max-w-sm animate-pulse rounded-xl bg-muted/40" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
