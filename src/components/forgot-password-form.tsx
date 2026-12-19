"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";
import { requestPasswordReset, type ResetRequestState } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const expired = useSearchParams().get("expired") === "1";
  const [email, setEmail] = useState("");
  const [state, formAction, pending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, undefined);

  if (state && "sent" in state) {
    return (
      <div className="w-full max-w-sm">
        <MailCheck className="size-8 text-emerald-400" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          If an account exists for <span className="text-foreground">{email}</span>, we&apos;ve sent a link to reset
          your password. It expires in an hour.
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-medium text-emerald-400 underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {expired
          ? "That reset link has expired or was already used. Enter your email for a new one."
          : "Enter your email and we'll send you a link to choose a new password."}
      </p>

      <form action={formAction} className="mt-6 space-y-3">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">
            Email
          </label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-10"
          />
        </div>

        {state && "error" in state && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}

        <Button type="submit" disabled={pending} className="h-10 w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Send reset link
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-emerald-400 underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
