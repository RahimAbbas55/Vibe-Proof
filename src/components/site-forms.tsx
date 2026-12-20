"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import {
  addSiteAction,
  removeSiteAction,
  runDeepCheckAction,
  verifySiteAction,
  type SiteActionState,
} from "@/app/(app)/deep-scan/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function Message({ state }: { state: SiteActionState }) {
  if (!state) return null;
  if ("error" in state) {
    return (
      <p role="alert" className="text-sm text-red-300">
        {state.error}
      </p>
    );
  }
  return state.message ? (
    <p role="status" className="text-sm text-emerald-300">
      {state.message}
    </p>
  ) : null;
}

export function AddSiteForm() {
  const [state, action, pending] = useActionState<SiteActionState, FormData>(addSiteAction, undefined);
  const [demoState, demoAction, demoPending] = useActionState<SiteActionState, FormData>(addSiteAction, undefined);
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="site-url" className="sr-only">
          Your app&apos;s URL
        </label>
        <Input id="site-url" name="url" placeholder="https://myapp.com" required className="h-9 flex-1" />
        <Button type="submit" size="lg" disabled={pending} className="h-9 px-4">
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Add site
        </Button>
      </form>
      <form action={demoAction}>
        <input type="hidden" name="demo" value="1" />
        <button
          type="submit"
          disabled={demoPending}
          className="text-sm font-medium text-emerald-400 underline-offset-4 hover:underline disabled:opacity-50"
        >
          {demoPending ? "Adding…" : "No app handy? Try it on the sample app"}
        </button>
      </form>
      <Message state={state} />
      <Message state={demoState} />
    </div>
  );
}

export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-border/60 px-2.5 py-1 text-xs font-medium hover:bg-muted"
    >
      {copied ? <Check className="size-3.5 text-emerald-400" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : label}
    </button>
  );
}

export function VerifyButton({ siteId }: { siteId: string }) {
  const [state, action, pending] = useActionState<SiteActionState, FormData>(verifySiteAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="siteId" value={siteId} />
      <Button type="submit" size="lg" disabled={pending} className="h-9 px-4">
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {pending ? "Checking your site…" : "Verify"}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function DeepCheckButton({ siteId, again }: { siteId: string; again: boolean }) {
  const [state, action, pending] = useActionState<SiteActionState, FormData>(runDeepCheckAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="siteId" value={siteId} />
      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className="h-9 bg-emerald-500 px-4 font-semibold text-emerald-950 hover:bg-emerald-400"
      >
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {pending ? "Checking your database…" : again ? "Run again" : "Run deep check"}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function RemoveSiteButton({ siteId }: { siteId: string }) {
  const [state, action, pending] = useActionState<SiteActionState, FormData>(removeSiteAction, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="siteId" value={siteId} />
      <button
        type="submit"
        disabled={pending}
        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
      >
        {pending ? "Removing…" : "Remove"}
      </button>
      <Message state={state} />
    </form>
  );
}
