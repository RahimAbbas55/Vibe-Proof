import type { RawFinding } from "../types";

/**
 * Checks the main page's HTTP response headers for missing browser protections.
 * `headers` must have lower-cased names.
 */
export function detectHeaderIssues(
  headers: Record<string, string>,
  context: { url: string; isHttps: boolean },
): RawFinding[] {
  const findings: RawFinding[] = [];
  const at = [context.url];
  const csp = headers["content-security-policy"] ?? "";

  if (!csp) {
    findings.push({
      ruleId: "header.missing_csp",
      title: "No Content-Security-Policy",
      severity: "medium",
      category: "headers",
      description:
        "Without a Content-Security-Policy, a single XSS bug lets an attacker run any script on your site, steal sessions and read what users type.",
      locations: at,
    });
  }

  if (context.isHttps && !headers["strict-transport-security"]) {
    findings.push({
      ruleId: "header.missing_hsts",
      title: "No Strict-Transport-Security (HSTS)",
      severity: "medium",
      category: "headers",
      description:
        "Browsers may still try plain HTTP first, giving attackers on public Wi-Fi a chance to intercept the connection before it upgrades to HTTPS.",
      locations: at,
    });
  }

  const frameOptions = (headers["x-frame-options"] ?? "").toLowerCase();
  const hasFrameAncestors = /frame-ancestors/i.test(csp);
  if (!hasFrameAncestors && frameOptions !== "deny" && frameOptions !== "sameorigin") {
    findings.push({
      ruleId: "header.missing_frame_protection",
      title: "Site can be embedded in other sites (clickjacking)",
      severity: "medium",
      category: "headers",
      description:
        "Another site can load yours in an invisible frame and trick users into clicking buttons, like 'Delete account' or 'Pay', without realising.",
      locations: at,
    });
  }

  if ((headers["x-content-type-options"] ?? "").toLowerCase() !== "nosniff") {
    findings.push({
      ruleId: "header.missing_nosniff",
      title: "No X-Content-Type-Options: nosniff",
      severity: "low",
      category: "headers",
      description:
        "Browsers may guess file types, which can turn an uploaded file into something that runs as a script.",
      locations: at,
    });
  }

  if (!headers["referrer-policy"]) {
    findings.push({
      ruleId: "header.missing_referrer_policy",
      title: "No Referrer-Policy",
      severity: "low",
      category: "headers",
      description:
        "Full URLs, which can include reset tokens or private IDs, may be sent to every third-party site your pages link to or load.",
      locations: at,
    });
  }

  if (!headers["permissions-policy"]) {
    findings.push({
      ruleId: "header.missing_permissions_policy",
      title: "No Permissions-Policy",
      severity: "info",
      category: "headers",
      description:
        "A Permissions-Policy limits which browser features (camera, microphone, location) your pages and embedded scripts can use.",
      locations: at,
    });
  }

  const poweredBy = headers["x-powered-by"];
  if (poweredBy) {
    findings.push({
      ruleId: "header.x_powered_by",
      title: "Server announces its technology",
      severity: "low",
      category: "headers",
      description: `The X-Powered-By header tells attackers exactly what your server runs, making it easier to look up known vulnerabilities.`,
      evidence: `X-Powered-By: ${poweredBy}`,
      locations: at,
    });
  }

  const allowOrigin = headers["access-control-allow-origin"];
  if (allowOrigin === "*") {
    const withCredentials = (headers["access-control-allow-credentials"] ?? "").toLowerCase() === "true";
    findings.push({
      ruleId: "header.cors_wildcard",
      title: "CORS allows every website",
      severity: withCredentials ? "high" : "low",
      category: "headers",
      description:
        "Access-Control-Allow-Origin: * lets any website read your responses. That's fine for public data, but risky if any of these endpoints return private information.",
      evidence: withCredentials
        ? "Access-Control-Allow-Origin: * with Access-Control-Allow-Credentials: true"
        : "Access-Control-Allow-Origin: *",
      locations: at,
    });
  }

  return findings;
}
