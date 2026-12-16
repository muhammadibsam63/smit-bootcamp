import { TOTP } from "otpauth";
export function generateMfaSecret(email: string) {
  const totp = new TOTP({ issuer: "SMIT BOOTCAMP", label: email, algorithm: "SHA1", digits: 6, period: 30 });
  return { secret: totp.secret.base32, uri: totp.toString() };
}
export function verifyMfa(secret: string, token: string) {
  const totp = new TOTP({ secret, issuer: "SMIT BOOTCAMP", algorithm: "SHA1", digits: 6, period: 30 });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}