"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authenticate, type AuthState } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordStrength } from "@/components/password-strength";

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/dashboard";
  const buying = next.startsWith("/api/checkout");
  const [mode, setMode] = useState<"signin" | "signup">(
    buying || searchParams.get("mode") === "signup" ? "signup" : "signin",
  );
  // Controlled, so the email survives React's form reset after a failed attempt.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, formAction, pending] = useActionState<AuthState, FormData>(authenticate, undefined);

  useEffect(() => {
    if (state && "redirectTo" in state) window.location.assign(state.redirectTo);
  }, [state]);

  const redirecting = !!state && "redirectTo" in state;

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">
        {mode === "signup" ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {buying
          ? "One quick step before checkout, so your report stays unlocked on any device."
          : mode === "signup"
            ? "Keep your reports and manage your plan."
            : "Sign in to see your reports and plan."}
      </p>

      <form action={formAction} className="mt-6 space-y-3">
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="next" value={next} />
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
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <label htmlFor="password" className="block text-sm font-medium">
              Password
            </label>
            {mode === "signin" && (
              <Link
                href="/forgot-password"
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 8 : undefined}
            maxLength={72}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-10"
          />
          {mode === "signup" && <PasswordStrength password={password} email={email} />}
        </div>

        {state && "error" in state && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}

        <Button
          type="submit"
          disabled={pending || redirecting}
          className="h-10 w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
        >
          {(pending || redirecting) && <Loader2 className="animate-spin" aria-hidden />}
          {mode === "signup" ? (buying ? "Create account and continue" : "Create account") : buying ? "Sign in and continue" : "Sign in"}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        {mode === "signup" ? "Already have an account?" : "New to Vibeproof?"}{" "}
        <button
          type="button"
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
          className="font-medium text-emerald-400 underline-offset-4 hover:underline"
        >
          {mode === "signup" ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
