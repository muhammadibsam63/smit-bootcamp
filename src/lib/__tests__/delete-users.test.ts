import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  countDocuments: vi.fn(),
  aggregate: vi.fn(),
  findById: vi.fn(),
  deleteOne: vi.fn(),
  sessionDeleteMany: vi.fn(),
  verificationDeleteMany: vi.fn(),
  invitationDeleteMany: vi.fn(),
  resetDeleteMany: vi.fn(),
  notificationDeleteMany: vi.fn(),
  qrDeleteMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/User", () => ({
  User: {
    find: mocks.find,
    countDocuments: mocks.countDocuments,
    aggregate: mocks.aggregate,
    findById: mocks.findById,
    deleteOne: mocks.deleteOne,
    findOne: vi.fn(),
    create: vi.fn(),
  },
}));
vi.mock("@/lib/models/Identity", () => ({
  EmailVerification: { deleteMany: mocks.verificationDeleteMany, findOne: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  Invitation: { deleteMany: mocks.invitationDeleteMany, findOne: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/models/PasswordReset", () => ({ PasswordReset: { deleteMany: mocks.resetDeleteMany, updateMany: vi.fn(), create: vi.fn() } }));
vi.mock("@/lib/models/Session", () => ({ Session: { deleteMany: mocks.sessionDeleteMany } }));
vi.mock("@/lib/models/Communication", () => ({ Notification: { deleteMany: mocks.notificationDeleteMany } }));
vi.mock("@/lib/models/AttendanceEvents", () => ({ QRChallenge: { deleteMany: mocks.qrDeleteMany } }));
vi.mock("@/lib/models/AuditLog", () => ({ SecurityEvent: { create: vi.fn(async () => ({})) } }));
vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({ id: "hr1", role: "hr", email: "hr@example.com", name: "HR", permissions: [] })),
  revokeUserSessions: vi.fn(async () => 2),
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}), newCorrelationId: () => "test-correlation" }));
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async () => ({ ok: true })),
  otpEmail: vi.fn(() => ({ subject: "s", html: "h", text: "t" })),
  invitationEmail: vi.fn(() => ({ subject: "s", html: "h", text: "t" })),
  passwordResetEmail: vi.fn(() => ({ subject: "s", html: "h", text: "t" })),
  appBaseUrl: () => "https://example.com",
}));
vi.mock("@/lib/notify", () => ({ notifyUser: vi.fn(async () => {}) }));

import { GET as listUsers } from "@/app/api/users/route";
import { POST as userAction } from "@/app/api/users/[id]/actions/route";

function getReq(query = "") {
  return { url: `https://example.com/api/users${query}`, headers: new Headers() } as never;
}
function postReq(body: unknown) {
  return { headers: new Headers(), json: async () => body } as never;
}
function chain(items: unknown[]) {
  const c: any = {};
  for (const m of ["select", "populate", "skip", "limit", "sort"]) c[m] = vi.fn(() => c);
  c.then = (resolve: any) => resolve(items);
  return c;
}
function fakeUser(over: Record<string, unknown> = {}) {
  return {
    _id: "user9",
    name: "Gone Student",
    email: "gone@example.com",
    role: "student",
    status: "deactivated",
    deletedAt: new Date(),
    emailVerified: true,
    save: vi.fn(async () => {}),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.find.mockReturnValue(chain([]));
  mocks.countDocuments.mockResolvedValue(0);
  mocks.aggregate
    .mockResolvedValueOnce([{ _id: "student", count: 9 }, { _id: "hr", count: 1 }])
    .mockResolvedValueOnce([{ _id: "active", count: 8 }, { _id: "deactivated", count: 3 }]);
  for (const m of [mocks.sessionDeleteMany, mocks.verificationDeleteMany, mocks.invitationDeleteMany, mocks.resetDeleteMany, mocks.notificationDeleteMany, mocks.qrDeleteMany]) {
    m.mockResolvedValue({ deletedCount: 1 });
  }
  mocks.deleteOne.mockResolvedValue({ deletedCount: 1 });
});

describe("Users list delete visibility", () => {
  it("default list excludes deactivated / soft-deleted users", async () => {
    const res = await listUsers(getReq());
    expect(res.status).toBe(200);
    const filter = mocks.find.mock.calls[0][0];
    expect(filter.status).toEqual({ $ne: "deactivated" });
    expect(filter.deletedAt).toEqual({ $eq: null });
  });

  it("search in default view still excludes removed users", async () => {
    await listUsers(getReq("?q=gone"));
    const filter = mocks.find.mock.calls[0][0];
    expect(filter.status).toEqual({ $ne: "deactivated" });
    expect(filter.deletedAt).toEqual({ $eq: null });
    expect(filter.$or).toBeTruthy();
  });

  it("deactivated tab shows only removed users, even with search", async () => {
    await listUsers(getReq("?status=deactivated&q=gone"));
    const filter = mocks.find.mock.calls[0][0];
    expect(filter.$and).toHaveLength(2);
    expect(JSON.stringify(filter)).toContain("deactivated");
    expect(filter.status).toBeUndefined();
  });

  it("role/All counts exclude removed users; deactivated count stays for the tab", async () => {
    const res = await listUsers(getReq());
    const json = await res.json();
    expect(json.data.counts.all).toBe(10);
    expect(json.data.counts.roles.student).toBe(9);
    expect(json.data.counts.statuses.deactivated).toBe(3);
    const rolePipeline = mocks.aggregate.mock.calls[0][0];
    expect(rolePipeline[0].$match.status).toEqual({ $ne: "deactivated" });
    expect(rolePipeline[0].$match.deletedAt).toEqual({ $eq: null });
  });
});

describe("Permanent delete + restore", () => {
  it("permanently deletes a deactivated user with typed-email confirmation and cascades identity records", async () => {
    mocks.findById.mockResolvedValue(fakeUser());
    const res = await userAction(postReq({ action: "permanent_delete", confirmEmail: "GONE@example.com" }), { params: Promise.resolve({ id: "user9" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.permanentlyDeleted).toBe(true);
    expect(mocks.deleteOne).toHaveBeenCalledWith({ _id: "user9" });
    expect(mocks.sessionDeleteMany).toHaveBeenCalled();
    expect(mocks.verificationDeleteMany).toHaveBeenCalled();
    expect(mocks.invitationDeleteMany).toHaveBeenCalled();
    expect(mocks.resetDeleteMany).toHaveBeenCalled();
    expect(mocks.notificationDeleteMany).toHaveBeenCalled();
  });

  it("rejects permanent delete with wrong confirmation email", async () => {
    mocks.findById.mockResolvedValue(fakeUser());
    const res = await userAction(postReq({ action: "permanent_delete", confirmEmail: "wrong@example.com" }), { params: Promise.resolve({ id: "user9" }) });
    expect(res.status).toBe(400);
    expect(mocks.deleteOne).not.toHaveBeenCalled();
  });

  it("rejects permanent delete of a user who was not removed first", async () => {
    mocks.findById.mockResolvedValue(fakeUser({ status: "active", deletedAt: undefined }));
    const res = await userAction(postReq({ action: "permanent_delete", confirmEmail: "gone@example.com" }), { params: Promise.resolve({ id: "user9" }) });
    expect(res.status).toBe(409);
    expect(mocks.deleteOne).not.toHaveBeenCalled();
  });

  it("cannot permanently delete own account", async () => {
    mocks.findById.mockResolvedValue(fakeUser({ _id: "hr1", role: "hr" }));
    const res = await userAction(postReq({ action: "permanent_delete", confirmEmail: "gone@example.com" }), { params: Promise.resolve({ id: "hr1" }) });
    expect(res.status).toBe(400);
    expect(mocks.deleteOne).not.toHaveBeenCalled();
  });

  it("restore reactivates a removed verified user and clears deletedAt", async () => {
    const user = fakeUser();
    mocks.findById.mockResolvedValue(user);
    const res = await userAction(postReq({ action: "restore" }), { params: Promise.resolve({ id: "user9" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.status).toBe("active");
    expect(user.deletedAt).toBeUndefined();
    expect(user.save).toHaveBeenCalled();
  });
});
