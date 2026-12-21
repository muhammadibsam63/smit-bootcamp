import argon2 from "argon2";

export const MIN_PASSWORD_LENGTH = 6;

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
 * Returns an error message when the password is too short, otherwise null.
 * Per product decision (Muhammad, 2026-12-21): minimum 6 characters only —
 * no letter/number/common-password composition requirements.
 */
export function passwordPolicy(password: string, context?: { email?: string; name?: string }): string | null {
  void context; // composition rules removed per product decision; signature kept for callers
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 128) return "Password must be 128 characters or fewer.";
  return null;
}
