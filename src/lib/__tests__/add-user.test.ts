import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  createUser: vi.fn(),
  createVerification: vi.fn(),
  sendEmail: vi.fn(),
  findUserById: vi.fn(),
  findVerification: vi.fn(),
  updateVerifications: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/User", () => ({
  User: { findOne: mocks.findOne, create: mocks.createUser, findById: mocks.findUserById, countDocuments: vi.fn() },
}));
vi.mock("@/lib/models/Identity", () => ({
  EmailVerification: { create: mocks.createVerification, findOne: mocks.findVerification, updateMany: mocks.updateVerifications },
  Invitation: { findOne: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/models/PasswordReset", () => ({ PasswordReset: { updateMany: vi.fn(), create: vi.fn() } }));
vi.mock("@/lib/models/AuditLog", () => ({ SecurityEvent: { create: vi.fn(async () => ({})) } }));
vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({ id: "hr1", role: "hr", email: "hr@example.com", name: "HR", permissions: [] })),
  revokeUserSessions: vi.fn(async () => 0),
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}), newCorrelationId: () => "test-correlation" }));
vi.mock("@/lib/email", () => ({
  sendEmail: mocks.sendEmail,
  otpEmail: vi.fn(() => ({ subject: "code", html: "<p>code</p>", text: "code" })),
  invitationEmail: vi.fn(() => ({ subject: "invite", html: "<p>i</p>", text: "i" })),
  passwordResetEmail: vi.fn(() => ({ subject: "reset", html: "<p>r</p>", text: "r" })),
  appBaseUrl: () => "https://example.com",
}));
vi.mock("@/lib/notify", () => ({ notifyUser: vi.fn(async () => {}) }));

import { POST as createUser } from "@/app/api/users/route";
import { POST as userAction } from "@/app/api/users/[id]/actions/route";

function req(body: unknown) {
  return {
    headers: new Headers(),
    json: async () => body,
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findOne.mockResolvedValue(null);
  mocks.createUser.mockImplementation(async (doc: Record<string, unknown>) => ({ _id: { toString: () => "user1" }, ...doc }));
  mocks.createVerification.mockImplementation(async (doc: Record<string, unknown>) => ({
    _id: { toString: () => "ver1" },
    ...doc,
    save: vi.fn(async () => {}),
  }));
  mocks.sendEmail.mockResolvedValue({ ok: true, id: "brevo-msg-1" });
});

describe("HR Add User", () => {
  it.each(["student", "staff", "mentor"])("creates a pending_verification %s and emails the OTP", async (role) => {
    const res = await createUser(req({ name: "Test User", email: `${role}@Example.com`, role }));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data).toMatchObject({ email: `${role}@example.com`, role, status: "pending_verification", emailSent: true });
    expect(json.data).not.toHaveProperty("otp");
    expect(json.data).not.toHaveProperty("password");
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: `${role}@example.com`, kind: "email_verification" }));
    const verification = await mocks.createVerification.mock.results[0].value;
    expect(verification.deliveryStatus).toBe("sent");
    expect(verification.deliveryId).toBe("brevo-msg-1");
  });

  it("auto-assigns the role permission profile and strips HR-only keys", async () => {
    const res = await createUser(req({
      name: "Mentor One", email: "mentor1@example.com", role: "mentor",
      permissions: ["attendance.qr.scan", "users.create", "reports.export"],
    }));
    expect(res.status).toBe(201);
    const created = mocks.createUser.mock.calls[0][0];
    expect(created.permissions).toEqual(expect.arrayContaining([
      "attendance.read", "assignments.manage", "grading.manage", "reports.view", "reports.export",
    ]));
    expect(created.permissions).not.toContain("attendance.qr.scan");
    expect(created.permissions.some((p: string) => p.startsWith("users."))).toBe(false);
  });

  it("rejects a duplicate email + role with 409 and sends nothing", async () => {
    mocks.findOne.mockResolvedValue({ _id: "existing" });
    const res = await createUser(req({ name: "Test User", email: "dup@example.com", role: "student" }));
    expect(res.status).toBe(409);
    expect(mocks.createUser).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("keeps the account pending_verification and reports the error when email delivery fails", async () => {
    mocks.sendEmail.mockResolvedValue({ ok: false, error: "Brevo is not configured" });
    const res = await createUser(req({ name: "Test User", email: "pending@example.com", role: "student" }));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data).toMatchObject({ status: "pending_verification", emailSent: false, emailError: "Brevo is not configured" });
    const verification = await mocks.createVerification.mock.results[0].value;
    expect(verification.deliveryStatus).toBe("failed");
  });
});

describe("HR resend verification", () => {
  it("invalidates old codes, emails a fresh OTP and tracks delivery", async () => {
    mocks.findUserById.mockResolvedValue({ _id: "user1", name: "Test User", email: "student@example.com", role: "student", status: "pending_verification" });
    mocks.findVerification.mockReturnValue({ sort: vi.fn(async () => ({ lastSentAt: new Date(Date.now() - 120_000) })) });
    mocks.updateVerifications.mockResolvedValue({});
    const res = await userAction(req({ action: "resend_verification" }), { params: Promise.resolve({ id: "user1" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.sent).toBe(true);
    expect(mocks.updateVerifications).toHaveBeenCalled();
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "student@example.com", kind: "email_verification" }));
    const verification = await mocks.createVerification.mock.results[0].value;
    expect(verification.deliveryStatus).toBe("sent");
  });
});
