/**
 * Password strength rules, shared by the sign-up form (live meter) and the
 * server actions (enforcement). Deliberately small: no dependency, no network.
 */

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72; // bcrypt, which Supabase uses, ignores bytes past 72.

/** The most common leaked passwords (and close variants). Compared case-insensitively. */
const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword",
  "12345678", "123456789", "1234567890", "12341234", "11111111", "00000000", "87654321", "123123123",
  "qwertyui", "qwerty123", "qwertyuiop", "1q2w3e4r", "1q2w3e4r5t", "zaq12wsx", "asdfghjk", "asdf1234",
  "iloveyou", "iloveyou1", "sunshine", "princess", "football", "baseball", "superman", "batman123",
  "welcome1", "welcome123", "letmein1", "trustno1", "dragon123", "monkey123", "starwars", "whatever",
  "abc12345", "abcd1234", "abcdefgh", "changeme", "default1", "admin123", "administrator", "test1234",
  "computer", "internet", "michael1", "jennifer", "jordan23", "liverpool", "chelsea1", "arsenal1",
  "pakistan", "pakistan123", "india123", "samsung1", "google123", "facebook", "linkedin", "secret123",
  "mypassword", "newpassword", "loveyou1", "freedom1", "shadow12", "master12", "hello123", "charlie1",
  "vibeproof", "vibeproof1", "vibeproof123", "supabase", "supabase123", "lovable123", "cursor123",
]);

export type StrengthLabel = "Too short" | "Too common" | "Weak" | "Fair" | "Good" | "Strong";

export interface PasswordStrength {
  /** 0 (unusable) to 4 (strong). The server accepts 2 and above. */
  score: 0 | 1 | 2 | 3 | 4;
  label: StrengthLabel;
  /** One short suggestion, or null when the password is strong. */
  hint: string | null;
}

export const MIN_ACCEPTED_SCORE = 2;

function isSequential(value: string): boolean {
  const s = value.toLowerCase();
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    const step = s.charCodeAt(i) - s.charCodeAt(i - 1);
    run = step === 1 || step === -1 ? run + 1 : 1;
    if (run >= 5) return true;
  }
  return false;
}

export function checkPassword(password: string, email?: string | null): PasswordStrength {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { score: 0, label: "Too short", hint: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  }

  const lower = password.toLowerCase();
  // Strip trailing digits/symbols so "Password2026!" still counts as common.
  const core = lower.replace(/[\d!@#$%^&*._-]+$/, "");
  if (COMMON.has(lower) || (core.length >= 6 && COMMON.has(core))) {
    return { score: 0, label: "Too common", hint: "This password is on lists attackers try first." };
  }

  const localPart = email?.split("@")[0]?.toLowerCase() ?? "";
  if (localPart.length >= 4 && lower.includes(localPart)) {
    return { score: 1, label: "Weak", hint: "Don't include your email address." };
  }
  if (new Set(lower).size <= 3) {
    return { score: 1, label: "Weak", hint: "Use more different characters." };
  }
  if (isSequential(password)) {
    return { score: 1, label: "Weak", hint: "Avoid runs like 12345 or abcde." };
  }

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let points = classes;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;

  if (points <= 2) {
    return { score: 2, label: "Fair", hint: "Longer is stronger: try 12+ characters or a few random words." };
  }
  if (points <= 4) {
    return {
      score: 3,
      label: "Good",
      hint: password.length < 12 ? "Add a few more characters to make it strong." : null,
    };
  }
  return { score: 4, label: "Strong", hint: null };
}

/** The error to show when a new password isn't acceptable, or null when it is. */
export function passwordProblem(password: string, email?: string | null): string | null {
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  const strength = checkPassword(password, email);
  if (strength.score >= MIN_ACCEPTED_SCORE) return null;
  return strength.hint ?? "Choose a stronger password.";
}
