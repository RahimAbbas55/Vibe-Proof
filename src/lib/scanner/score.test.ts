import { describe, expect, it } from "vitest";
import { getFix } from "./fixes";
import { computeScore, gradeFor } from "./score";
import type { Severity } from "./types";

const f = (...severities: Severity[]) => severities.map((severity) => ({ severity }));

describe("computeScore", () => {
  it("gives a clean site 100 and an A", () => {
    expect(computeScore([])).toMatchObject({ score: 100, grade: "A" });
  });

  it("ignores info findings", () => {
    expect(computeScore(f("info", "info")).score).toBe(100);
  });

  it("caps any site with a critical finding in F territory", () => {
    const { score, grade, counts } = computeScore(f("critical"));
    expect(score).toBeLessThanOrEqual(35);
    expect(grade).toBe("F");
    expect(counts.critical).toBe(1);
  });

  it("caps any site with a high finding at 65", () => {
    expect(computeScore(f("high")).score).toBe(65);
  });

  it("never goes below zero", () => {
    expect(computeScore(f("critical", "critical", "critical", "high")).score).toBe(0);
  });

  it("scores a typical vibe-coded site with only header gaps as a B", () => {
    expect(computeScore(f("medium", "medium", "low", "low", "info")).grade).toBe("B");
  });
});

describe("gradeFor", () => {
  it("maps score boundaries to grades", () => {
    expect([90, 89, 75, 74, 60, 59, 40, 39].map(gradeFor)).toEqual(["A", "B", "B", "C", "C", "D", "D", "F"]);
  });
});

describe("getFix", () => {
  it("tailors secret fixes to the detected stack", () => {
    const fix = getFix({
      ruleId: "secret.openai",
      evidence: "sk-proj-a8…E1u",
      locations: ["https://app.test/assets/index.js"],
      stack: ["Vite", "Lovable"],
    });
    expect(fix.steps.join(" ")).toContain("VITE_");
    expect(fix.aiPrompt).toContain("https://app.test/assets/index.js");
  });

  it("has a specific guide for every non-secret rule the scanner emits", () => {
    const rules = [
      "header.missing_csp",
      "header.missing_hsts",
      "header.missing_frame_protection",
      "header.missing_nosniff",
      "header.missing_referrer_policy",
      "header.missing_permissions_policy",
      "header.x_powered_by",
      "header.cors_wildcard",
      "cookie.missing_secure",
      "cookie.missing_httponly",
      "cookie.missing_samesite",
      "transport.no_https",
      "transport.no_https_redirect",
      "exposure.source_maps",
      "platform.supabase_detected",
      "platform.firebase_detected",
    ];
    for (const ruleId of rules) {
      expect(getFix({ ruleId, locations: [] }).summary, ruleId).not.toMatch(/^Review this issue/);
    }
  });
});
