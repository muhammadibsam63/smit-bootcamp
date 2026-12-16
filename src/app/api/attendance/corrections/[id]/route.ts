import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { Enrollment } from "@/lib/models/Academic";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

const schema = z.object({ status: z.enum(["approved", "rejected"]), reviewNote: z.string().max(300).optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);
    const { id } = await params;
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const correction = await AttendanceCorrection.findById(id);
    if (!correction) return fail("Request not found", 404);
    if (correction.status !== "pending") return fail("This request is already reviewed.", 409);

    if (parsed.data.status === "approved") {
      const date = correction.date;
      let record: any = await Attendance.findOne({ studentId: correction.userId, date });
      if (!record) {
        let batchId: any = undefined;
        const enrollment = await Enrollment.findOne({ studentId: correction.userId, status: "active" }).sort({ createdAt: -1 });
        if (enrollment) batchId = enrollment.batchId;
        record = new Attendance({ studentId: correction.userId, batchId, date, status: "present", method: "manual", markedBy: s.id });
      }
      if (correction.requestedCheckInAt) record.checkInAt = correction.requestedCheckInAt;
      if (correction.requestedCheckOutAt) record.checkOutAt = correction.requestedCheckOutAt;
      if (record.checkInAt) {
        if (!record.status || record.status === "absent") record.status = "present";
        record.markedBy = s.id;
        record.method = record.method || "manual";
      }
      if (record.checkInAt && record.checkOutAt) {
        record.workedMinutes = Math.max(0, Math.round((new Date(record.checkOutAt).getTime() - new Date(record.checkInAt).getTime()) / 60000));
      }
      record.notes = [record.notes, `Corrected by HR (${correction.kind.replace(/_/g, " ")})`].filter(Boolean).join(" · ");
      await record.save();
      audit(s, "attendance.correction_approved", "Attendance", record._id.toString(), { correctionId: id, userId: correction.userId.toString() }).catch(() => {});
    }

    correction.status = parsed.data.status;
    correction.reviewNote = parsed.data.reviewNote;
    correction.reviewedBy = s.id as any;
    correction.reviewedAt = new Date();
    await correction.save();
    await audit(s, "attendance.correction_reviewed", "AttendanceCorrection", id, { status: parsed.data.status });
    return ok({ item: correction });
  } catch (e) { return handleApiError(e); }
}
