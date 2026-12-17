import argon2 from "argon2";

export const MIN_PASSWORD_LENGTH = 12;

/**
 * Small local blocklist of very common / easily guessed passwords and patterns.
 * Compared in lower-case against the whole password and its letters-only form.
 */
const COMMON_PASSWORDS = new Set([
  "password", "password1", "password12", "password123", "password1234", "password12345",
  "passw0rd", "p@ssw0rd", "p@ssword123", "123456789012", "1234567890123", "1234567890ab",
  "qwertyuiop12", "qwerty123456", "qwertyuiop123", "abcdefghijkl", "abcd1234efgh",
  "letmein12345", "welcome12345", "welcome@1234", "admin1234567", "administrator1",
  "iloveyou1234", "monkey123456", "dragon123456", "football1234", "baseball1234",
  "superman1234", "batman123456", "trustno1234", "changeme1234", "default12345",
  "student12345", "smitbootcamp", "smit12345678", "smitbootcamp1", "karachi12345",
  "pakistan1234", "pakistan@123", "asdfghjkl123", "zxcvbnm12345", "1q2w3e4r5t6y",
  "q1w2e3r4t5y6", "aa1234567890", "abc123456789", "test12345678", "welcome@123",
]);

export async function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export async function verifyPassword(hash: string | undefined | null, password: string) {
  if (!hash) return false;
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Returns an error message when the password is weak, otherwise null.
 * Rules: at least 12 characters, at least one letter, at least one number,
 * not a commonly compromised password, and not built from the user's name or email.
 */
export function passwordPolicy(password: string, context?: { email?: string; name?: string }): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[a-zA-Z]/.test(password)) return "Password must include a letter.";
  if (!/[0-9]/.test(password)) return "Password must include a number.";
  const lower = password.toLowerCase();
  const lettersOnly = lower.replace(/[^a-z]/g, "");
  if (COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(lettersOnly)) {
    return "This password is too common or easily guessed. Choose a different password.";
  }
  if (/(.)\1{5,}/.test(password)) return "Avoid repeating the same character many times.";
  if (/^(?:0123456789|1234567890|abcdefghij|qwertyuiop)/.test(lower)) {
    return "Avoid simple sequences like 1234567890 or qwertyuiop.";
  }
  if (context?.email) {
    const local = context.email.split("@")[0]?.toLowerCase();
    if (local && local.length >= 4 && lower.includes(local)) return "Password must not contain your email address.";
  }
  if (context?.name) {
    const parts = context.name.toLowerCase().split(/\s+/).filter((p) => p.length >= 4);
    if (parts.some((p) => lower.includes(p))) return "Password must not contain your name.";
  }
  return null;
}
