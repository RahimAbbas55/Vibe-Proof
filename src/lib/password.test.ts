import { describe, expect, it } from "vitest";
import { checkPassword, passwordProblem } from "./password";

describe("checkPassword", () => {
  it("rejects short passwords", () => {
    expect(checkPassword("Ab1!").label).toBe("Too short");
  });

  it("rejects common passwords, including decorated variants", () => {
    expect(checkPassword("password123").label).toBe("Too common");
    expect(checkPassword("Password2026!").label).toBe("Too common");
    expect(checkPassword("QWERTY123").label).toBe("Too common");
  });

  it("rejects passwords built from the email address", () => {
    expect(checkPassword("rahimabbas!9", "rahimabbas@example.com").score).toBe(1);
  });

  it("rejects repeated characters and keyboard runs", () => {
    expect(checkPassword("aaaabbbb").score).toBe(1);
    expect(checkPassword("xy123456z").score).toBe(1);
  });

  it("grades by length and variety", () => {
    expect(checkPassword("bluehorse").label).toBe("Fair");
    expect(checkPassword("Bluehorse7").label).toBe("Good");
    expect(checkPassword("Blue-horse-battery-7").label).toBe("Strong");
  });
});

describe("passwordProblem", () => {
  it("accepts fair and better, and explains rejections", () => {
    expect(passwordProblem("bluehorse")).toBeNull();
    expect(passwordProblem("password123")).toMatch(/attackers/);
    expect(passwordProblem("a".repeat(80))).toMatch(/at most/);
  });
});
