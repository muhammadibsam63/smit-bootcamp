import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { AttendanceQrSession, AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { Attendance } from "@/lib/models/Attendance";
import { Enrollment, Bootcamp, Batch } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import type { SessionUser } from "@/lib/auth/session";
import { dayStartInTz } from "@/lib/attendance";
import { consumeQrToken, getQrState, isValidQrToken, QrFlowError, rotateQrSession } from "@/lib/attendance-qr";

/**
 * Real-database test of the automatic attendance QR rotation flow.
 * Runs against a separate database (smit_qa_test) and drops it afterwards.
 */

let hrId = "";
let student1: SessionUser;
let student2: SessionUser;
let student3: SessionUser;
let unenrolled: SessionUser;
let studentNoBatch: SessionUser;
let batchId: string;
let hrUser: SessionUser;

async function mkUser(email: string, name: string, role: "hr" | "student"): Promise<SessionUser> {
  const u = await User.create({ email, name, role, status: "active", emailVerified: true, passwordHash: "x" });
  return { id: u._id.toString(), email, name, role, permissions: [] };
}

async function scan(student: SessionUser, token: string) {
  try {
    return { ok: true as const, data: await consumeQrToken({ user: student, rawToken: token, ip: "127.0.0.1" }) };
  } catch (e) {
    if (e instanceof QrFlowError) return { ok: false as const, status: e.status, message: e.message };
    throw e;
  }
}

beforeAll(async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing for integration test");
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all([User.init(), Attendance.init(), AttendanceQrSession.init(), AttendanceEvent.init(), Enrollment.init()]);

  const hr = await mkUser("qa-hr@smit.test", "QA HR", "hr");
  hrId = hr.id;
  hrUser = hr;
  student1 = await mkUser("qa-s1@smit.test", "Ayesha Student", "student");
  student2 = await mkUser("qa-s2@smit.test", "Bilal Student", "student");
  student3 = await mkUser("qa-s3@smit.test", "Sana Student", "student");
  unenrolled = await mkUser("qa-s4@smit.test", "Unenrolled Student", "student");
  studentNoBatch = await mkUser("qa-s5@smit.test", "Inactive Batch Student", "student");

  const bootcamp = await Bootcamp.create({ name: "QA Bootcamp", slug: `qa-bootcamp-${Date.now()}`, status: "published" });
  const batch = await Batch.create({ bootcampId: bootcamp._id, name: "QA Batch", code: `QA-${Date.now()}`, status: "active" });
  batchId = batch._id.toString();
  for (const s of [student1, student2, student3]) {
    await Enrollment.create({ studentId: s.id, batchId: batch._id, status: "active" });
  }
  const archivedBatch = await Batch.create({ bootcampId: bootcamp._id, name: "QA Archived Batch", code: `QAA-${Date.now()}`, status: "archived" });
  await Enrollment.create({ studentId: studentNoBatch.id, batchId: archivedBatch._id, status: "active" });
});

afterAll(async () => {
  try {
    await mongoose.connection.dropDatabase();
  } catch { /* ignore cleanup errors */ }
  await mongoose.disconnect();
});

describe("automatic attendance QR rotation", () => {
  it("generates unpredictable tokens and replaces the previous active token", async () => {
    const a = await rotateQrSession(hrId);
    const b = await rotateQrSession(hrId);
    expect(isValidQrToken(a.token)).toBe(true);
    expect(isValidQrToken(b.token)).toBe(true);
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(40);
    const old = await AttendanceQrSession.findById(a._id).lean();
    expect(old?.status).toBe("replaced");
    const active = await AttendanceQrSession.find({ issuedBy: hrId, status: "active" }).lean();
    expect(active).toHaveLength(1);
    expect(active[0].token).toBe(b.token);
  });

  it("does not rotate on invalid tokens or wrong roles", async () => {
    const activeBefore = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const bad = await scan(student1, "not-a-real-token-but-long-enough-xxxxxxxxxxxx");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.status).toBe(400);
    const wrongRole = await scan(hrUser, activeBefore!.token);
    expect(wrongRole.ok).toBe(false);
    if (!wrongRole.ok) expect(wrongRole.status).toBe(403);
    const noEnrollment = await scan(unenrolled, activeBefore!.token);
    expect(noEnrollment.ok).toBe(false);
    if (!noEnrollment.ok) expect(noEnrollment.status).toBe(403);
    const activeAfter = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(activeAfter?.token).toBe(activeBefore!.token);
    expect(activeAfter?._id.toString()).toBe(activeBefore!._id.toString());
  });

  it("rejects a student whose batch is not active without rotating the QR", async () => {
    const activeBefore = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const res = await scan(studentNoBatch, activeBefore!.token);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.message).toMatch(/no active batch/i);
    }
    const activeAfter = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(activeAfter?._id.toString()).toBe(activeBefore!._id.toString());
  });

  it("records check-in, consumes the token, and rotates the QR automatically", async () => {
    const session = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const res = await scan(student1, session!.token);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.action).toBe("check_in");
    expect(["present", "late"]).toContain(res.data.status);
    expect(res.data.nextAction).toBe("check_out");
    expect(res.data.student?.name).toBe("Ayesha Student");
    expect(res.data.student?.studentId).toMatch(/^SMIT-[A-Z0-9]{6}$/);
    expect(res.data.batch?.name).toBe("QA Batch");
    expect(res.data.bootcamp?.name).toBe("QA Bootcamp");
    expect(res.data.method).toBe("qr");
    expect(res.data.timezone).toBe("Asia/Karachi");

    const old = await AttendanceQrSession.findById(session!._id).lean();
    expect(old?.status).toBe("consumed");
    expect(old?.result?.action).toBe("check_in");

    const next = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(next).toBeTruthy();
    expect(String(next!._id)).toBe(res.data.nextSessionId);
    expect(next!.token).not.toBe(session!.token);

    const date = dayStartInTz(new Date(), "Asia/Karachi");
    const rec = await Attendance.findOne({ studentId: student1.id, date }).lean();
    expect(rec?.checkInAt).toBeTruthy();
    expect(rec?.method).toBe("qr");
    expect(String(rec?.batchId)).toBe(batchId);

    const events = await AttendanceEvent.find({ userId: student1.id, date, source: "qr" }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("check_in");

    const state = await getQrState({ issuedBy: hrId, baseUrl: "http://localhost:3000", issuerName: "QA HR" });
    expect(state.session?.status).toBe("active");
    expect(state.session?.id).toBe(res.data.nextSessionId);
    expect(state.session?.url).toContain("/student/attendance/scan?token=");
    expect(state.recent[0]?.name).toBe("Ayesha Student");
    expect(state.recent[0]?.studentId).toMatch(/^SMIT-[A-Z0-9]{6}$/);
    expect(state.recent[0]?.batch).toBe("QA Batch");
    expect(state.recent[0]?.method).toBe("qr");
    expect(state.recent[0]?.action).toBe("check_in");
    expect(state.today.checkIns).toBeGreaterThanOrEqual(1);
  });

  it("rejects a replayed token without changing attendance or rotating the QR", async () => {
    const used = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "consumed" }).lean();
    const activeBefore = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const replay = await scan(student1, used!.token);
    expect(replay.ok).toBe(false);
    if (!replay.ok) {
      expect(replay.status).toBe(409);
      expect(replay.message).toMatch(/already used/i);
    }
    const activeAfter = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(activeAfter?._id.toString()).toBe(activeBefore!._id.toString());
    const date = dayStartInTz(new Date(), "Asia/Karachi");
    expect(await AttendanceEvent.countDocuments({ userId: student1.id, date, source: "qr" })).toBe(1);
  });

  it("records check-out on the next valid scan and rotates again", async () => {
    const date = dayStartInTz(new Date(), "Asia/Karachi");
    // Move check-in back in time so the configured minimum working duration is satisfied.
    await Attendance.updateOne({ studentId: student1.id, date }, { $set: { checkInAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });
    const active = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const res = await scan(student1, active!.token);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.action).toBe("check_out");
    expect(res.data.checkOutAt).toBeTruthy();
    expect(res.data.workedMinutes ?? 0).toBeGreaterThanOrEqual(179);
    expect(res.data.nextAction).toBe("complete");

    const rec = await Attendance.findOne({ studentId: student1.id, date }).lean();
    expect(rec?.checkOutAt).toBeTruthy();
    expect(await AttendanceEvent.countDocuments({ userId: student1.id, date, source: "qr" })).toBe(2);

    const next = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(String(next?._id)).toBe(res.data.nextSessionId);
    expect(next?.token).not.toBe(active!.token);
  });

  it("blocks a further scan once attendance is complete and keeps the active QR valid", async () => {
    const activeBefore = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    const res = await scan(student1, activeBefore!.token);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.message).toMatch(/already complete/i);
    }
    const activeAfter = await AttendanceQrSession.findOne({ issuedBy: hrId, status: "active" }).lean();
    expect(activeAfter?._id.toString()).toBe(activeBefore!._id.toString());
    expect(activeAfter?.status).toBe("active");
  });

  it("rejects an expired token with 410 and does not rotate the QR", async () => {
    const fresh = await rotateQrSession(hrId);
    await AttendanceQrSession.updateOne({ _id: fresh._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await scan(student2, fresh.token);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(410);
      expect(res.message).toMatch(/expired/i);
    }
    const expired = await AttendanceQrSession.findById(fresh._id).lean();
    expect(expired?.status).toBe("expired");
    expect(await AttendanceQrSession.countDocuments({ issuedBy: hrId, status: "active" })).toBe(0);
  });

  it("lets exactly one student win when two scans race for the same token", async () => {
    const fresh = await rotateQrSession(hrId);
    const results = await Promise.all([scan(student2, fresh.token), scan(student3, fresh.token)]);
    const wins = results.filter((r) => r.ok);
    const losses = results.filter((r) => !r.ok);
    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(1);
    if (!losses[0].ok) expect(losses[0].status).toBe(409);

    const date = dayStartInTz(new Date(), "Asia/Karachi");
    const recs = await Attendance.find({ studentId: { $in: [student2.id, student3.id] }, date }).lean();
    expect(recs).toHaveLength(1);
    expect(recs[0].checkInAt).toBeTruthy();

    // The successful scan rotated the QR to exactly one fresh active session.
    const active = await AttendanceQrSession.find({ issuedBy: hrId, status: "active" }).lean();
    expect(active).toHaveLength(1);
    expect(active[0].token).not.toBe(fresh.token);
  });
});
