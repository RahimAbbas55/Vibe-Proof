import type { RawFinding } from "../types";

export interface ParsedCookie {
  name: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string | null;
}

/** Parses one Set-Cookie header value. */
export function parseSetCookie(header: string): ParsedCookie {
  const [pair, ...attributes] = header.split(";").map((part) => part.trim());
  const name = pair.split("=")[0]?.trim() ?? "";
  let secure = false;
  let httpOnly = false;
  let sameSite: string | null = null;

  for (const attr of attributes) {
    const [key, value] = attr.split("=").map((s) => s.trim());
    const k = key.toLowerCase();
    if (k === "secure") secure = true;
    else if (k === "httponly") httpOnly = true;
    else if (k === "samesite") sameSite = (value ?? "").toLowerCase() || null;
  }

  return { name, secure, httpOnly, sameSite };
}

/** Cookies whose names suggest they hold a login session or token. */
const SESSION_NAME = /sess|sid|auth|token|jwt|login|sb-|supabase|next-auth|remember/i;

/** Analytics and marketing cookies (Segment, Google, PostHog, Mixpanel, Meta, Hotjar, Amplitude). */
const ANALYTICS_COOKIE = /^(ajs_|_ga|_gid|_gcl|ph_|mp_|_fbp|_fbc|_hj|amp_|AMP_)/;

function looksLikeSession(name: string): boolean {
  return SESSION_NAME.test(name) && !ANALYTICS_COOKIE.test(name);
}

/** Checks the cookies set by the main page. One finding per kind of issue, listing the affected cookies. */
export function detectCookieIssues(
  setCookies: string[],
  context: { url: string; isHttps: boolean },
): RawFinding[] {
  const cookies = setCookies.map(parseSetCookie).filter((c) => c.name);
  if (cookies.length === 0) return [];

  const findings: RawFinding[] = [];
  const at = [context.url];
  const names = (list: ParsedCookie[]) => list.map((c) => c.name).join(", ");

  const notSecure = context.isHttps ? cookies.filter((c) => !c.secure) : [];
  if (notSecure.length > 0) {
    findings.push({
      ruleId: "cookie.missing_secure",
      title: "Cookies can be sent over plain HTTP",
      severity: notSecure.some((c) => looksLikeSession(c.name)) ? "medium" : "low",
      category: "cookies",
      description:
        "Cookies without the Secure flag can leak over an unencrypted connection, for example on public Wi-Fi.",
      evidence: names(notSecure),
      locations: at,
    });
  }

  const readableSessions = cookies.filter((c) => !c.httpOnly && looksLikeSession(c.name));
  if (readableSessions.length > 0) {
    findings.push({
      ruleId: "cookie.missing_httponly",
      title: "Session cookies are readable by JavaScript",
      severity: "medium",
      category: "cookies",
      description:
        "Session cookies without HttpOnly can be stolen by any injected script, letting an attacker log in as your user.",
      evidence: names(readableSessions),
      locations: at,
    });
  }

  const noSameSite = cookies.filter((c) => !c.sameSite);
  if (noSameSite.length > 0) {
    findings.push({
      ruleId: "cookie.missing_samesite",
      title: "Cookies have no SameSite setting",
      severity: "low",
      category: "cookies",
      description:
        "Without SameSite, other websites may be able to trigger actions on your site using your users' logged-in cookies (CSRF).",
      evidence: names(noSameSite),
      locations: at,
    });
  }

  return findings;
}
