import "server-only";
import { randomBytes } from "node:crypto";
import * as cheerio from "cheerio";
import type { DeepCheckResult } from "@/lib/scanner/deep";
import { safeFetch } from "@/lib/scanner/safe-fetch";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const VERIFICATION_META = "vibeproof-verification";
export const VERIFICATION_FILE = "/.well-known/vibeproof.txt";
export const MAX_SITES = 10;

export interface Site {
  id: string;
  url: string;
  token: string;
  isDemo: boolean;
  verifiedAt: string | null;
  deepCheck: DeepCheckResult | null;
  deepCheckedAt: string | null;
  createdAt: string;
}

interface SiteRow {
  id: string;
  user_id: string;
  url: string;
  token: string;
  is_demo: boolean;
  verified_at: string | null;
  deep_check: DeepCheckResult | null;
  deep_checked_at: string | null;
  created_at: string;
}

function toSite(row: SiteRow): Site {
  return {
    id: row.id,
    url: row.url,
    token: row.token,
    isDemo: row.is_demo,
    verifiedAt: row.verified_at,
    deepCheck: row.deep_check,
    deepCheckedAt: row.deep_checked_at,
    createdAt: row.created_at,
  };
}

export function newVerificationToken(): string {
  return `vp-${randomBytes(12).toString("hex")}`;
}

export async function listSites(userId: string): Promise<Site[]> {
  const { data, error } = await supabaseAdmin()
    .from("sites")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to list sites: ${error.message}`);
  return (data as SiteRow[]).map(toSite);
}

/** A site, only if it belongs to this user. */
export async function getSite(userId: string, siteId: string): Promise<Site | null> {
  const { data, error } = await supabaseAdmin()
    .from("sites")
    .select("*")
    .eq("id", siteId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load site: ${error.message}`);
  return data ? toSite(data as SiteRow) : null;
}

/** Adds a site, or returns the existing one for the same URL. */
export async function addSite(
  userId: string,
  url: string,
  options: { isDemo?: boolean } = {},
): Promise<{ site: Site } | { error: "limit" }> {
  const existing = await supabaseAdmin().from("sites").select("*").eq("user_id", userId).eq("url", url).maybeSingle();
  if (existing.error) throw new Error(`Failed to load site: ${existing.error.message}`);
  if (existing.data) return { site: toSite(existing.data as SiteRow) };

  const { count, error: countError } = await supabaseAdmin()
    .from("sites")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (countError) throw new Error(`Failed to count sites: ${countError.message}`);
  if ((count ?? 0) >= MAX_SITES) return { error: "limit" };

  const { data, error } = await supabaseAdmin()
    .from("sites")
    .insert({
      user_id: userId,
      url,
      token: newVerificationToken(),
      is_demo: options.isDemo ?? false,
      // The built-in demo app is ours, so it needs no proof.
      verified_at: options.isDemo ? new Date().toISOString() : null,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to add site: ${error.message}`);
  return { site: toSite(data as SiteRow) };
}

export async function deleteSite(userId: string, siteId: string): Promise<void> {
  const { error } = await supabaseAdmin().from("sites").delete().eq("id", siteId).eq("user_id", userId);
  if (error) throw new Error(`Failed to remove site: ${error.message}`);
}

export async function markSiteVerified(userId: string, siteId: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("sites")
    .update({ verified_at: new Date().toISOString() })
    .eq("id", siteId)
    .eq("user_id", userId);
  if (error) throw new Error(`Failed to verify site: ${error.message}`);
}

export async function saveDeepCheck(userId: string, siteId: string, result: DeepCheckResult): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("sites")
    .update({ deep_check: result, deep_checked_at: result.checkedAt })
    .eq("id", siteId)
    .eq("user_id", userId);
  if (error) throw new Error(`Failed to save deep check: ${error.message}`);
}

/** "www.example.com" and "example.com" count as the same site. */
function sameHost(a: string, b: string): boolean {
  return a.replace(/^www\./, "") === b.replace(/^www\./, "");
}

/** True if the token appears in a vibeproof-verification meta tag of this HTML. */
export function htmlHasToken(html: string, token: string): boolean {
  const $ = cheerio.load(html);
  return $(`meta[name="${VERIFICATION_META}"]`)
    .toArray()
    .some((el) => ($(el).attr("content") ?? "").trim() === token);
}

/**
 * Looks for the token on the page itself (meta tag) or at /.well-known/vibeproof.txt.
 * Redirects are followed, but the token only counts on the same site.
 */
export async function checkVerification(url: string, token: string, allowPrivate: boolean): Promise<boolean> {
  const host = new URL(url).hostname;
  try {
    const page = await safeFetch(url, { allowPrivate, maxBytes: 2 * 1024 * 1024, timeoutMs: 10_000 });
    if (page.status < 400 && sameHost(new URL(page.url).hostname, host) && htmlHasToken(page.body, token)) return true;
  } catch {
    // Try the file instead.
  }
  try {
    const file = await safeFetch(new URL(VERIFICATION_FILE, url), { allowPrivate, maxBytes: 4096, timeoutMs: 8_000 });
    return file.status === 200 && sameHost(new URL(file.url).hostname, host) && file.body.trim() === token;
  } catch {
    return false;
  }
}
