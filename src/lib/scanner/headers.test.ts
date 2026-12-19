import { describe, expect, it } from "vitest";
import { detectCookieIssues, parseSetCookie } from "./detectors/cookies";
import { detectHeaderIssues } from "./detectors/headers";

const ctx = { url: "https://app.test/", isHttps: true };
const ruleIds = (findings: { ruleId: string }[]) => findings.map((f) => f.ruleId).sort();

const HARDENED = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=()",
};

describe("detectHeaderIssues", () => {
  it("reports every missing protection on a bare response", () => {
    expect(ruleIds(detectHeaderIssues({}, ctx))).toEqual([
      "header.missing_csp",
      "header.missing_frame_protection",
      "header.missing_hsts",
      "header.missing_nosniff",
      "header.missing_permissions_policy",
      "header.missing_referrer_policy",
    ]);
  });

  it("reports nothing for a hardened response", () => {
    expect(detectHeaderIssues(HARDENED, ctx)).toEqual([]);
  });

  it("accepts X-Frame-Options instead of frame-ancestors", () => {
    const headers = { ...HARDENED, "content-security-policy": "default-src 'self'", "x-frame-options": "DENY" };
    expect(detectHeaderIssues(headers, ctx)).toEqual([]);
  });

  it("doesn't ask for HSTS on plain HTTP", () => {
    const ids = ruleIds(detectHeaderIssues({}, { url: "http://app.test/", isHttps: false }));
    expect(ids).not.toContain("header.missing_hsts");
  });

  it("flags X-Powered-By and wildcard CORS, escalating CORS with credentials", () => {
    const findings = detectHeaderIssues(
      {
        ...HARDENED,
        "x-powered-by": "Express",
        "access-control-allow-origin": "*",
        "access-control-allow-credentials": "true",
      },
      ctx,
    );
    expect(ruleIds(findings)).toEqual(["header.cors_wildcard", "header.x_powered_by"]);
    expect(findings.find((f) => f.ruleId === "header.cors_wildcard")?.severity).toBe("high");
  });
});

describe("cookies", () => {
  it("parses Set-Cookie attributes", () => {
    expect(parseSetCookie("sid=abc; Path=/; Secure; HttpOnly; SameSite=Lax")).toEqual({
      name: "sid",
      secure: true,
      httpOnly: true,
      sameSite: "lax",
    });
  });

  it("reports nothing for well-configured cookies", () => {
    expect(detectCookieIssues(["sid=abc; Secure; HttpOnly; SameSite=Lax"], ctx)).toEqual([]);
  });

  it("flags insecure session cookies", () => {
    const findings = detectCookieIssues(["session_token=abc; Path=/"], ctx);
    expect(ruleIds(findings)).toEqual(["cookie.missing_httponly", "cookie.missing_samesite", "cookie.missing_secure"]);
    expect(findings.find((f) => f.ruleId === "cookie.missing_secure")?.severity).toBe("medium");
  });

  it("doesn't treat analytics cookies as login sessions", () => {
    const findings = detectCookieIssues(["ajs_session_id=abc; Secure; SameSite=Lax", "ph_session=1; Secure; SameSite=Lax"], ctx);
    expect(findings).toEqual([]);
  });

  it("doesn't demand HttpOnly on non-session cookies", () => {
    const findings = detectCookieIssues(["theme=dark; Secure; SameSite=Lax"], ctx);
    expect(findings).toEqual([]);
  });
});
