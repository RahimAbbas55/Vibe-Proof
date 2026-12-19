import { describe, expect, it } from "vitest";
import { decodeJwtPayload, detectSecrets, maskSecret } from "./detectors/secrets";
import type { SourceFile } from "./types";

// Fake secrets are assembled at runtime so no real-looking key ever sits in the repo
// (and GitHub push protection doesn't flag this file).
const join = (...parts: string[]) => parts.join("");
const RANDOM = "a8Kd02LmQz7RtYv3Nw9XcB4pHs6JfE1u";

function fakeJwt(payload: Record<string, unknown>): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256", typ: "JWT" })}.${enc(payload)}.${"s1gnatureS1gnature"}`;
}

const js = (content: string): SourceFile[] => [{ url: "https://app.test/assets/index.js", kind: "script", content }];

describe("detectSecrets", () => {
  it("flags a Supabase service_role JWT as critical", () => {
    const token = fakeJwt({ iss: "supabase", ref: "abcdefghijklmnopqrst", role: "service_role" });
    const findings = detectSecrets(js(`const supabase = createClient(url, "${token}")`));
    expect(findings).toHaveLength(1);
    expect(findings[0].ruleId).toBe("secret.supabase_service_role");
    expect(findings[0].severity).toBe("critical");
  });

  it("ignores the public anon JWT", () => {
    const token = fakeJwt({ iss: "supabase", ref: "abcdefghijklmnopqrst", role: "anon" });
    expect(detectSecrets(js(`createClient(url, "${token}")`))).toEqual([]);
  });

  it("flags Stripe live keys as critical and test keys as medium", () => {
    const live = join("sk_", "live_", RANDOM);
    const test = join("sk_", "test_", RANDOM);
    const findings = detectSecrets(js(`const a="${live}"; const b="${test}";`));
    const byRule = Object.fromEntries(findings.map((f) => [f.ruleId, f.severity]));
    expect(byRule["secret.stripe_live_secret"]).toBe("critical");
    expect(byRule["secret.stripe_test_secret"]).toBe("medium");
  });

  it("doesn't flag Stripe publishable keys", () => {
    expect(detectSecrets(js(`const pk="${join("pk_", "live_", RANDOM)}"`))).toEqual([]);
  });

  it("tells Anthropic and OpenAI keys apart", () => {
    const anthropic = join("sk-", "ant-", "api03-", RANDOM, RANDOM);
    const openai = join("sk-", "proj-", RANDOM, RANDOM);
    const ids = detectSecrets(js(`x("${anthropic}"); y("${openai}")`)).map((f) => f.ruleId).sort();
    expect(ids).toEqual(["secret.anthropic", "secret.openai"]);
  });

  it("flags database URLs that include a password", () => {
    const url = join("postgres", "ql://postgres:", "hunter2pass", "@db.abcdefghijklmnopqrst.supabase.co:5432/postgres");
    const [finding] = detectSecrets(js(`const db = "${url}"`));
    expect(finding.ruleId).toBe("secret.database_url");
    expect(finding.evidence).not.toContain("hunter2pass");
  });

  it("skips obvious placeholders", () => {
    const placeholder = join("sk_", "live_", "xxxxxxxxxxxxxxxxxxxxxxxx");
    const filler = join("sk_", "live_", "aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(detectSecrets(js(`"${placeholder}" "${filler}" "sk_live_YOUR_KEY_HERE_1234567"`))).toEqual([]);
  });

  it("reports one finding per secret, listing every file it appears in", () => {
    const key = join("sk_", "live_", RANDOM);
    const files: SourceFile[] = [
      { url: "https://app.test/a.js", kind: "script", content: `"${key}"` },
      { url: "https://app.test/b.js", kind: "script", content: `"${key}" "${key}"` },
    ];
    const findings = detectSecrets(files);
    expect(findings).toHaveLength(1);
    expect(findings[0].locations).toEqual(["https://app.test/a.js", "https://app.test/b.js"]);
  });

  it("never puts the full secret in the evidence", () => {
    const key = join("sk_", "live_", RANDOM);
    const [finding] = detectSecrets(js(`"${key}"`));
    expect(finding.evidence).not.toBe(key);
    expect(finding.evidence).toContain("…");
  });
});

describe("helpers", () => {
  it("decodes JWT payloads and rejects non-JWTs", () => {
    expect(decodeJwtPayload(fakeJwt({ role: "anon" }))).toEqual({ role: "anon" });
    expect(decodeJwtPayload("not.a.jwt")).toBeNull();
    expect(decodeJwtPayload("nope")).toBeNull();
  });

  it("masks secrets and connection-string passwords", () => {
    expect(maskSecret(join("sk_", "live_", RANDOM))).toMatch(/^sk_live_a8…E1u$|^sk_live_a8…fE1u$/);
    expect(maskSecret("postgres://user:secret@host/db")).toBe("postgres://user:••••••@host/db");
  });
});
