import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findVerificationById: vi.fn(),
  consumeVerification: vi.fn(),
  updateVerification: vi.fn(),
  findUserById: vi.fn(),
  invitationUpdateMany: vi.fn(),
  invitationCreate: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/User", () => ({ User: { findById: mocks.findUserById } }));
vi.mock("@/lib/models/Identity", () => ({
  EmailVerification: {
    findById: mocks.findVerificationById,
    findOneAndUpdate: mocks.consumeVerification,
    updateOne: mocks.updateVerification,
  },
  Invitation: { updateMany: mocks.invitationUpdateMany, create: mocks.invitationCreate },
}));
vi.mock("@/lib/models/AuditLog", () => ({ SecurityEvent: { create: vi.fn(async () => ({})) } }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}), newCorrelationId: () => "test-correlation" }));
vi.mock("@/lib/email", () => ({
  sendEmail: mocks.sendEmail,
  invitationEmail: vi.fn(() => ({ subject: "invite", html: "<p>i</p>", text: "i" })),
  appBaseUrl: () => "https://example.com",
}));

import { POST as verifyOtp } from "@/app/api/auth/verify-otp/route";
import { hashOtp } from "@/lib/auth/tokens";

const VID = "507f1f77bcf86cd799439011";
function req(body: unknown) {
  return { headers: new Headers(), json: async () => body } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findVerificationById.mockResolvedValue({
    _id: VID,
    userId: "user1",
    email: "student@example.com",
    role: "student",
    otpHash: hashOtp("123456"),
    expiresAt: new Date(Date.now() + 10 * 60_000),
    attempts: 0,
    maxAttempts: 5,
    createdBy: "hr1",
  });
  mocks.consumeVerification.mockResolvedValue({ _id: VID, consumedAt: new Date() });
  mocks.findUserById.mockResolvedValue({
    _id: "user1",
    name: "Test User",
    email: "student@example.com",
    role: "student",
    status: "pending_verification",
    save: vi.fn(async () => {}),
  });
  mocks.invitationUpdateMany.mockResolvedValue({});
  mocks.invitationCreate.mockImplementation(async (doc: Record<string, unknown>) => ({ _id: "inv1", ...doc, save: vi.fn(async () => {}) }));
  // Invitation email fails (broken SMTP): flow must still reach set-password.
  mocks.sendEmail.mockResolvedValue({ ok: false, error: "Brevo SMTP authentication failed" });
});

describe("verify OTP -> set password", () => {
  it("returns a direct activationPath even when the invitation email fails", async () => {
    const res = await verifyOtp(req({ vid: VID, otp: "123456" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.verified).toBe(true);
    expect(json.data.emailSent).toBe(false);
    expect(json.data.activationPath).toMatch(/^\/activate\?token=[a-f0-9]{64}$/);
    const user = await mocks.findUserById.mock.results[0].value;
    expect(user.emailVerified).toBe(true);
    expect(user.status).toBe("verified");
  });

  it("rejects a wrong code and counts the attempt", async () => {
    const res = await verifyOtp(req({ vid: VID, otp: "000000" }));
    expect(res.status).toBe(400);
    expect(mocks.updateVerification).toHaveBeenCalled();
    expect(mocks.invitationCreate).not.toHaveBeenCalled();
  });
});
