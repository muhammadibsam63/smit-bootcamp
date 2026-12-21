import crypto from "crypto";

const secret = () => process.env.SESSION_SECRET || "dev-secret-change-me-in-production-please-32chars";

/** Cryptographically secure 6-digit numeric OTP. */
export function generateOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Keyed hash (HMAC-SHA256) so OTPs are never stored in plaintext. */
export function hashOtp(otp: string): string {
  return crypto.createHmac("sha256", secret()).update(`otp:${otp}`).digest("hex");
}

/** Random opaque token (returned once to the client, stored only as a SHA-256 hash). */
export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function generateChallenge(): string {
  return crypto.randomBytes(24).toString("base64url");
}

const QR_PREFIX = "smitqr";

/** QR payload = "smitqr.<random challenge>.<hmac>" — no personal data, no database id. */
export function signQrChallenge(challenge: string): string {
  const sig = crypto.createHmac("sha256", secret()).update(`qr:${challenge}`).digest("base64url");
  return `${QR_PREFIX}.${challenge}.${sig}`;
}

export function parseQrPayload(payload: string): { challenge: string } | null {
  if (typeof payload !== "string" || payload.length > 256) return null;
  const parts = payload.trim().split(".");
  if (parts.length !== 3 || parts[0] !== QR_PREFIX) return null;
  const [, challenge, sig] = parts;
  if (!challenge || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(`qr:${challenge}`).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return { challenge };
}

const SESSION_QR_PREFIX = "smitatt";

/** HR session QR payload = "smitatt.<publicId>.<random token>.<hmac>". No personal data, no DB id. */
export function signSessionQr(publicId: string, token: string): string {
  const sig = crypto.createHmac("sha256", secret()).update(`attsession:${publicId}.${token}`).digest("base64url");
  return `${SESSION_QR_PREFIX}.${publicId}.${token}.${sig}`;
}

export function parseSessionQrPayload(payload: string): { publicId: string; token: string } | null {
  if (typeof payload !== "string" || payload.length > 320) return null;
  const parts = payload.trim().split(".");
  if (parts.length !== 4 || parts[0] !== SESSION_QR_PREFIX) return null;
  const [, publicId, token, sig] = parts;
  if (!publicId || !token || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(`attsession:${publicId}.${token}`).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return { publicId, token };
}
