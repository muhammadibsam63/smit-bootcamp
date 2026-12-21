import { describe, expect, it } from "vitest";
import { generateChallenge, parseSessionQrPayload, signSessionQr, hashToken, safeEqualHex } from "@/lib/auth/tokens";
import { sessionScopeError, SESSION_TOKEN_TTL_SECONDS, SCANNER_ROLES } from "@/lib/attendance-session";

const now = new Date("2026-12-21T04:00:00Z");
const active = { status: "active", eligibleRoles: ["student", "mentor", "staff"] };

describe("HR session QR token", () => {
  it("round-trips signed payload with no personal data or DB id", () => {
    const token = generateChallenge();
    const payload = signSessionQr("abc123public", token);
    expect(payload.startsWith("smitatt.")).toBe(true);
    expect(parseSessionQrPayload(payload)).toEqual({ publicId: "abc123public", token });
    expect(payload).not.toContain("@");
  });
  it("rejects tampered, foreign and expired-shape payloads", () => {
    const payload = signSessionQr("pub1", generateChallenge());
    const parts = payload.split(".");
    expect(parseSessionQrPayload("")).toBeNull();
    expect(parseSessionQrPayload("smitqr.abc.def")).toBeNull(); // old personal QR
    expect(parseSessionQrPayload(`${parts[0]}.${parts[1]}.${generateChallenge()}.${parts[3]}`)).toBeNull();
    expect(parseSessionQrPayload(`${payload}x`)).toBeNull();
    expect(parseSessionQrPayload("x".repeat(400))).toBeNull();
  });
  it("stores only token hash; rotation invalidates old token", () => {
    const oldToken = generateChallenge();
    const newToken = generateChallenge();
    expect(safeEqualHex(hashToken(oldToken), hashToken(oldToken))).toBe(true);
    expect(safeEqualHex(hashToken(oldToken), hashToken(newToken))).toBe(false);
    expect(SESSION_TOKEN_TTL_SECONDS).toBeLessThanOrEqual(60);
  });
});

describe("session scope eligibility", () => {
  it("allows student/mentor/staff, never HR as scanner", () => {
    expect([...SCANNER_ROLES]).toEqual(["student", "mentor", "staff"]);
    for (const role of SCANNER_ROLES) expect(sessionScopeError(active, { role }, now)).toBeNull();
    expect(sessionScopeError(active, { role: "hr" }, now)).toMatch(/not eligible/i);
  });
  it("paused and ended sessions reject scans", () => {
    expect(sessionScopeError({ ...active, status: "paused" }, { role: "student" }, now)).toMatch(/paused/i);
    expect(sessionScopeError({ ...active, status: "ended" }, { role: "student" }, now)).toMatch(/ended/i);
  });
  it("time window is enforced with server time", () => {
    expect(sessionScopeError({ ...active, startsAt: new Date(now.getTime() + 60000) }, { role: "student" }, now)).toMatch(/not started/i);
    expect(sessionScopeError({ ...active, endsAt: new Date(now.getTime() - 1000) }, { role: "student" }, now)).toMatch(/ended/i);
  });
  it("campus, bootcamp and batch scope are enforced", () => {
    expect(sessionScopeError({ ...active, campusId: "campus-a" }, { role: "student", campusId: "campus-b" }, now)).toMatch(/different campus/i);
    expect(sessionScopeError({ ...active, campusId: "campus-a" }, { role: "student", campusId: "campus-a" }, now)).toBeNull();
    expect(sessionScopeError({ ...active, eligibleBootcampIds: ["bc1"] }, { role: "student", bootcampId: "bc2" }, now)).toMatch(/bootcamp is not eligible/i);
    expect(sessionScopeError({ ...active, eligibleBatchIds: ["b1"] }, { role: "mentor", batchId: "b2" }, now)).toMatch(/batch is not eligible/i);
    expect(sessionScopeError({ ...active, eligibleRoles: ["student"] }, { role: "staff" }, now)).toMatch(/role is not eligible/i);
  });
});
