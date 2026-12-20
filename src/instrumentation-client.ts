import posthog from "posthog-js";
import { track } from "@/lib/analytics";

/**
 * Starts PostHog in the browser before the app becomes interactive. Events go
 * through /ingest on our own domain (see next.config.ts), so ad blockers don't
 * silently drop them. Does nothing until NEXT_PUBLIC_POSTHOG_KEY is set.
 */
const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (key) {
  try {
    posthog.init(key, {
      api_host: "/ingest",
      ui_host: (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").includes(".eu.")
        ? "https://eu.posthog.com"
        : "https://us.posthog.com",
      defaults: "2025-05-24", // page views on client-side navigation, page leaves
      person_profiles: "identified_only",
      // Report URLs carry an unguessable scan id that acts as access to a bought report. Keep them out of analytics.
      before_send: (event) => {
        if (!event) return event;
        for (const prop of ["$current_url", "$pathname", "$referrer", "$prev_pageview_pathname"]) {
          const value = event.properties?.[prop];
          if (typeof value === "string") event.properties[prop] = value.replace(/\/scan\/[0-9a-f-]{36}/gi, "/scan/:id");
        }
        return event;
      },
      session_recording: { maskAllInputs: true },
    });
  } catch (err) {
    console.error("PostHog failed to start", err);
  }

  // Checkout and billing buttons are plain HTML forms (they work without JavaScript),
  // so catch their submits here instead of wiring each one.
  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const action = new URL(form.action, window.location.href).pathname;
      if (action === "/api/checkout") {
        const data = new FormData(form);
        track(
          "checkout_started",
          { plan: String(data.get("plan") ?? "report"), placement: form.dataset.placement ?? "unknown" },
          { beforeNavigation: true },
        );
      } else if (action === "/api/portal") {
        track("billing_portal_opened", {}, { beforeNavigation: true });
      }
    },
    { capture: true },
  );
}
