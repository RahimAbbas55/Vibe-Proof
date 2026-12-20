"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";

const STAGES = [
  "Loading your page",
  "Reading your JavaScript bundles",
  "Looking for leaked keys",
  "Checking headers, cookies and HTTPS",
  "Scoring your app",
];

/** Advances the progress list on a timer while the scan runs. The last stage waits for the real result. */
function useStage(active: boolean): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 1600);
    return () => {
      clearInterval(timer);
      setStage(0);
    };
  }, [active]);
  return stage;
}

export function ScanForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stage = useStage(running);
  const inFlight = useRef<AbortController | null>(null);

  // Next.js keeps this page alive (hidden) after navigating away, state included.
  // Reset when it's hidden, so coming back shows the form rather than a stale
  // progress list, and stop a scan the user walked away from from redirecting them later.
  useLayoutEffect(() => {
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
      setRunning(false);
      setError(null);
    };
  }, []);

  async function scan(body: { url: string } | { demo: true }) {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const isDemo = "demo" in body;
    const placement = window.location.pathname === "/" ? "landing" : window.location.pathname.slice(1);
    track("scan_started", { demo: isDemo, placement });
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        id?: string;
        score?: number;
        grade?: string;
        error?: { code?: string; message: string };
      };
      if (!res.ok || !data.id) {
        track("scan_failed", { demo: isDemo, placement, code: data.error?.code ?? `http_${res.status}` });
        setError(data.error?.message ?? "Something went wrong. Please try again.");
        setRunning(false);
        return;
      }
      if (controller.signal.aborted) return;
      track("scan_completed", { demo: isDemo, placement, score: data.score, grade: data.grade });
      router.push(`/scan/${data.id}`);
    } catch {
      if (controller.signal.aborted) return; // the user left the page
      setError("We couldn't reach Vibeproof. Check your connection and try again.");
      setRunning(false);
    }
  }

  if (running) {
    return (
      <div className="rounded-xl border border-border/60 bg-card/50 p-6 text-left" aria-live="polite">
        <ol className="space-y-3">
          {STAGES.map((label, i) => (
            <li
              key={label}
              className={`flex items-center gap-3 text-sm ${i > stage ? "text-muted-foreground/50" : ""}`}
            >
              {i < stage ? (
                <Check className="size-4 text-emerald-400" aria-hidden />
              ) : i === stage ? (
                <Loader2 className="size-4 animate-spin text-emerald-400" aria-hidden />
              ) : (
                <span className="size-4" aria-hidden />
              )}
              {label}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) void scan({ url: url.trim() });
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="scan-url" className="sr-only">
          Your app&apos;s URL
        </label>
        <Input
          id="scan-url"
          type="text"
          inputMode="url"
          autoComplete="url"
          autoFocus
          placeholder="https://your-app.lovable.app"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="h-12 flex-1 text-base"
          aria-invalid={error ? true : undefined}
        />
        <Button type="submit" className="h-12 bg-emerald-500 px-6 text-base text-emerald-950 hover:bg-emerald-400">
          Scan my app
          <ArrowRight aria-hidden />
        </Button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}

      <p className="mt-4 text-sm text-muted-foreground">
        No app handy?{" "}
        <button
          type="button"
          onClick={() => void scan({ demo: true })}
          className="inline-flex items-center gap-1 font-medium text-emerald-400 underline-offset-4 hover:underline"
        >
          <Sparkles className="size-3.5" aria-hidden />
          Scan a sample app
        </button>{" "}
        with real-looking leaks.
      </p>
    </div>
  );
}
