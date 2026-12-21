import { beforeAll, describe, expect, it } from "vitest";
import { hashPassword, passwordPolicy, verifyPassword } from "@/lib/auth/password";
import { expandPermissions, hasPermission } from "@/lib/auth/permissions";
import { generateChallenge, generateOtp, generateToken, hashOtp, hashToken, parseQrPayload, signQrChallenge } from "@/lib/auth/tokens";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-that-is-long-enough-for-testing-123456";
});

describe("password policy", () => {
  it("rejects short passwords", () => {
    expect(passwordPolicy("Abc12345")).toMatch(/12 characters/);
  });
  it("requires a letter and a number", () => {
    expect(passwordPolicy("abcdefghijkl")).toMatch(/number/);
    expect(passwordPolicy("123456789012")).toMatch(/letter/);
  });
  it("blocks common compromised passwords", () => {
    expect(passwordPolicy("Password1234")).toMatch(/common|guessed/);
    expect(passwordPolicy("1234567890ab")).toMatch(/common|guessed|sequence/);
    expect(passwordPolicy("qwertyuiop12")).toMatch(/common|guessed/);
  });
  it("blocks passwords derived from name or email", () => {
    expect(passwordPolicy("AyeshaKhan2026!", { name: "Ayesha Khan" })).toMatch(/name/);
    expect(passwordPolicy("student1@2026x", { email: "student1@example.com" })).toMatch(/email/);
  });
  it("accepts a strong 12+ character password", () => {
    expect(passwordPolicy("RiverStone47Moon!", { name: "Ayesha Khan", email: "ayesha@example.com" })).toBeNull();
  });
  it("hashes with Argon2id and verifies", async () => {
    const hash = await hashPassword("RiverStone47Moon!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "RiverStone47Moon!")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword99!")).toBe(false);
    expect(await verifyPassword("", "anything")).toBe(false);
  });
});

const student = { id: "1", email: "s@x.com", name: "S", role: "student" as const, permissions: [] };
const hr = { id: "2", email: "h@x.com", name: "H", role: "hr" as const, permissions: [] };
const staff = { id: "3", email: "st@x.com", name: "St", role: "staff" as const, permissions: ["users.read", "attendance.manage"], permissionsCustomized: true };
const mentorLegacy = { id: "4", email: "m@x.com", name: "M", role: "mentor" as const, permissions: [] };
const staffZero = { id: "5", email: "z@x.com", name: "Z", role: "staff" as const, permissions: [], permissionsCustomized: true };

describe("central permission service", () => {
  it("gives HR every permission", () => {
    expect(hasPermission(hr, "users.delete")).toBe(true);
    expect(hasPermission(hr, "audit.view")).toBe(true);
    expect(hasPermission(hr, "anything.at.all")).toBe(true);
  });
  it("denies students by default", () => {
    expect(hasPermission(student, "users.read")).toBe(false);
    expect(hasPermission(student, "attendance.mark")).toBe(false);
  });
  it("expands legacy permissions to explicit keys", () => {
    // Personal-QR scanning is HR-only: legacy attendance.manage no longer expands to it.
    expect(expandPermissions(["attendance.manage"]).has("attendance.qr.scan")).toBe(false);
    expect(hasPermission(staff, "attendance.qr.scan")).toBe(false);
    expect(hasPermission({ ...staff, permissions: ["attendance.qr.scan"] }, "attendance.qr.scan")).toBe(false);
    expect(hasPermission(hr, "attendance.qr.scan")).toBe(true);
    expect(hasPermission(staff, "attendance.approve")).toBe(true);
    // users.* is HR-only under role profiles, even if stored on a staff account.
    expect(hasPermission(staff, "users.read")).toBe(false);
    expect(hasPermission(staff, "users.create")).toBe(false);
    expect(hasPermission(staff, "users.delete")).toBe(false);
  });
  it("gives legacy mentor accounts default teaching permissions only", () => {
    expect(hasPermission(mentorLegacy, "attendance.read")).toBe(true);
    expect(hasPermission(mentorLegacy, "attendance.mark")).toBe(false);
    expect(hasPermission(mentorLegacy, "grading.manage")).toBe(true);
    expect(hasPermission(mentorLegacy, "users.create")).toBe(false);
    expect(hasPermission(mentorLegacy, "finance.manage")).toBe(false);
  });
  it("denies a new account whose HR-assigned permissions are empty", () => {
    expect(hasPermission(staffZero, "attendance.mark")).toBe(false);
    expect(hasPermission(staffZero, "users.read")).toBe(false);
  });
});

describe("token and QR helpers", () => {
  it("generates 6-digit OTPs and keyed hashes", () => {
    for (let i = 0; i < 20; i++) {
      const otp = generateOtp();
      expect(otp).toMatch(/^\d{6}$/);
      expect(hashOtp(otp)).toHaveLength(64);
      expect(hashOtp(otp)).not.toContain(otp);
    }
    expect(hashOtp("123456")).toBe(hashOtp("123456"));
  });
  it("generates random opaque tokens and hashes them", () => {
    const a = generateToken(32), b = generateToken(32);
    expect(a).not.toBe(b);
    expect(a).toHaveLength(64);
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).toBe(hashToken(a));
  });
  it("signs and parses QR payloads without personal data", () => {
    const challenge = generateChallenge();
    const payload = signQrChallenge(challenge);
    expect(payload.startsWith("smitqr.")).toBe(true);
    expect(payload).not.toContain("email");
    expect(parseQrPayload(payload)?.challenge).toBe(challenge);
  });
  it("rejects tampered, malformed and wrong-prefix QR payloads", () => {
    const challenge = generateChallenge();
    const payload = signQrChallenge(challenge);
    const tampered = payload.slice(0, -2) + (payload.endsWith("AA") ? "BB" : "AA");
    expect(parseQrPayload(tampered)).toBeNull();
    expect(parseQrPayload(`other.${challenge}.sig`)).toBeNull();
    expect(parseQrPayload("garbage")).toBeNull();
    expect(parseQrPayload("")).toBeNull();
    // a signature from challenge A cannot be moved to challenge B
    const parts = payload.split(".");
    expect(parseQrPayload(`${parts[0]}.${generateChallenge()}.${parts[2]}`)).toBeNull();
  });
});
