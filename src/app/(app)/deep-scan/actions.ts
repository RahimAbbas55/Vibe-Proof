"use server";

import { refresh } from "next/cache";
import { trackServer } from "@/lib/analytics-server";
import { allowPrivateTargets, publicEnv } from "@/lib/env";
import { getViewer } from "@/lib/entitlements";
import { ScanError } from "@/lib/scanner";
import { runDeepCheck } from "@/lib/scanner/deep";
import { normalizeUrl } from "@/lib/scanner/safe-fetch";
import { addSite, checkVerification, deleteSite, getSite, MAX_SITES, markSiteVerified, saveDeepCheck } from "@/lib/sites";

export type SiteActionState = { error: string } | { ok: true; message?: string } | undefined;

/** One deep check per site per minute. */
const DEEP_CHECK_COOLDOWN_MS = 60_000;

function demoUrl(): string {
  return new URL("/demo/leaky-app", publicEnv.appUrl).toString();
}

async function requirePro(): Promise<{ userId: string } | { error: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to use the deep check." };
  if (!viewer.isPro) return { error: "The deep database check is part of Pro." };
  return { userId: viewer.userId };
}

function siteIdFrom(formData: FormData): string {
  return String(formData.get("siteId") ?? "");
}

export async function addSiteAction(_prev: SiteActionState, formData: FormData): Promise<SiteActionState> {
  const auth = await requirePro();
  if ("error" in auth) return auth;

  const isDemo = formData.get("demo") === "1";
  let url: string;
  try {
    url = isDemo ? demoUrl() : normalizeUrl(String(formData.get("url") ?? ""), { allowPrivate: allowPrivateTargets }).toString();
  } catch (err) {
    if (err instanceof ScanError) return { error: err.message };
    throw err;
  }
  if (url === demoUrl() && !isDemo) {
    return { error: "Use “Try it on the sample app” for the demo app." };
  }

  const result = await addSite(auth.userId, url, { isDemo });
  if ("error" in result) return { error: `You can add up to ${MAX_SITES} sites. Remove one first.` };
  await trackServer(auth.userId, "deep_scan_site_added", { demo: isDemo });
  refresh();
  return { ok: true };
}

export async function verifySiteAction(_prev: SiteActionState, formData: FormData): Promise<SiteActionState> {
  const auth = await requirePro();
  if ("error" in auth) return auth;
  const site = await getSite(auth.userId, siteIdFrom(formData));
  if (!site) return { error: "That site wasn't found." };
  if (site.verifiedAt) return { ok: true };

  const found = await checkVerification(site.url, site.token, allowPrivateTargets);
  if (!found) {
    return {
      error: "We couldn't find your code yet. Check the tag is in the page's <head> and that your latest version is deployed, then try again.",
    };
  }
  await markSiteVerified(auth.userId, site.id);
  await trackServer(auth.userId, "deep_scan_site_verified");
  refresh();
  return { ok: true, message: "Verified. You can run the deep check now." };
}

export async function runDeepCheckAction(_prev: SiteActionState, formData: FormData): Promise<SiteActionState> {
  const auth = await requirePro();
  if ("error" in auth) return auth;
  const site = await getSite(auth.userId, siteIdFrom(formData));
  if (!site) return { error: "That site wasn't found." };
  if (!site.verifiedAt) return { error: "Verify you own this site first." };
  if (site.deepCheckedAt && Date.now() - new Date(site.deepCheckedAt).getTime() < DEEP_CHECK_COOLDOWN_MS) {
    return { error: "You just ran a check on this site. Wait a minute before running it again." };
  }

  try {
    const result = await runDeepCheck(site.url, {
      allowPrivate: allowPrivateTargets || site.isDemo,
      apiBaseOverride: site.isDemo ? new URL("/demo/leaky-app/supabase", publicEnv.appUrl).toString().replace(/\/$/, "") : undefined,
    });
    await saveDeepCheck(auth.userId, site.id, result);
    await trackServer(auth.userId, "deep_scan_completed", {
      demo: site.isDemo,
      status: result.status,
      tables: result.tables.length,
      readable: result.tables.filter((t) => t.access === "readable").length,
      critical: result.findings.filter((f) => f.severity === "critical").length,
    });
  } catch (err) {
    if (err instanceof ScanError) return { error: err.message };
    console.error("deep check failed", err);
    return { error: "Something went wrong on our side. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function removeSiteAction(_prev: SiteActionState, formData: FormData): Promise<SiteActionState> {
  const auth = await requirePro();
  if ("error" in auth) return auth;
  await deleteSite(auth.userId, siteIdFrom(formData));
  refresh();
  return { ok: true };
}
