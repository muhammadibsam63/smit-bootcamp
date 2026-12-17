import { NextRequest } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { Attendance } from "@/lib/models/Attendance";
import { Batch, Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { BOOTCAMP_SLUG } from "@/lib/bootcamp";
import { Bootcamp } from "@/lib/models/Academic";

const issueSchema = z.object({
  studentId: z.string(),
  batchId: z.string(),
  title: z.string().trim().min(2).max(160).optional(),
  overrideReason: z.string().trim().min(5).max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get("studentId");
    const filter: Record<string, unknown> = {};
    if (studentId && isValidObjectId(studentId)) filter.studentId = studentId;
    if (s.role === "student") filter.studentId = s.id;
    else if (s.role === "mentor") {
      const batches = await Batch.find({ mentorIds: s.id }).select("_id").lean();
      filter.batchId = { $in: batches.map((b) => b._id) };
    }
    const items = await Certificate.find(filter)
      .populate("studentId", "name email")
      .populate("batchId", "name code")
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "certificates.manage")) return fail("Forbidden", 403);
    const parsed = issueSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { studentId, batchId, title, overrideReason } = parsed.data;
    if (!isValidObjectId(studentId) || !isValidObjectId(batchId)) return fail("Select a valid student and batch.", 400);

    await connectDB();
    const program = await Bootcamp.findOne({ slug: BOOTCAMP_SLUG }).select("_id name").lean();
    const batch = await Batch.findOne({ _id: batchId, bootcampId: program?._id }).lean();
    if (!batch) return fail("Batch not found under Blockchain 8.0.", 404);
    const student = await User.findOne({ _id: studentId, role: "student" }).select("name status deletedAt").lean();
    if (!student || student.deletedAt) return fail("Student not found.", 404);

    const enrollment = await Enrollment.findOne({ studentId, batchId, status: { $in: ["active", "completed"] } }).lean();
    const attendance = await Attendance.find({ studentId }).select("status").lean();
    const attended = attendance.filter((a: any) => a.status === "present" || a.status === "late" || a.status === "half_day").length;
    const attendanceRate = attendance.length ? Math.round((attended / attendance.length) * 100) : 0;
    const eligible = !!enrollment && attendance.length >= 1 && attendanceRate >= 75;

    if (!eligible && !overrideReason) {
      return fail(
        `Student does not meet the certificate eligibility rule (active or completed batch enrollment, at least 1 attendance record and 75% attendance). Current attendance: ${attendanceRate}%. Provide an override reason to issue with HR approval.`,
        409
      );
    }

    const certId = "SMIT-BC8-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    const item = await Certificate.create({
      studentId,
      batchId,
      certificateId: certId,
      title: title || `Blockchain 8.0 — ${title || "Certificate of Completion"}`.slice(0, 180),
      issuedBy: s.id,
      qrCode: certId,
    });
    await audit(s, "certificate.issued", "Certificate", item._id.toString(), { certificateId: certId, studentId, batchId, attendanceRate, overrideReason: overrideReason || null });
    return ok({ item }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
