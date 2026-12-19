"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { updatePassword, type AuthState } from "@/app/auth/actions";
import { PasswordStrength } from "@/components/password-strength";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ResetPasswordForm({ email }: { email: string | null }) {
  const [password, setPassword] = useState("");
  const [state, formAction, pending] = useActionState<AuthState, FormData>(updatePassword, undefined);

  useEffect(() => {
    if (state && "redirectTo" in state) window.location.assign(state.redirectTo);
  }, [state]);

  const redirecting = !!state && "redirectTo" in state;

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      {email && <p className="mt-1 text-sm text-muted-foreground">For {email}</p>}

      <form action={formAction} className="mt-6 space-y-3">
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium">
            New password
          </label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-10"
          />
          <PasswordStrength password={password} email={email ?? undefined} />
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
          Save new password
        </Button>
      </form>
    </div>
  );
}
