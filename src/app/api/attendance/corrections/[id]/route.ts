import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { Enrollment } from "@/lib/models/Academic";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { computeWorkedMinutes } from "@/lib/attendance-rules";
import { clientIp } from "@/lib/rate-limit";

const schema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().max(500).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "attendance.approve")) return fail("Only HR can review correction requests.", 403);
    const { id } = await params;
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const correction = await AttendanceCorrection.findById(id);
    if (!correction) return fail("Request not found", 404);
    if (correction.status !== "pending") return fail("This request is already reviewed.", 409);

    const correlationId = newCorrelationId();
    const ip = clientIp(req);

    // Atomic claim prevents two HR users from reviewing the same request twice.
    const claimed = await AttendanceCorrection.findOneAndUpdate(
      { _id: correction._id, status: "pending" },
      { $set: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedBy: s.id, reviewedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!claimed) return fail("This request was already reviewed by another HR user.", 409);

    if (parsed.data.status === "approved") {
      const date = correction.date;
      let record: any = await Attendance.findOne({ studentId: correction.userId, date });
      const previous = attendanceSnapshot(record);
      if (!record) {
        let batchId: any = undefined;
        const enrollment = await Enrollment.findOne({ studentId: correction.userId, status: "active" }).sort({ createdAt: -1 });
        if (enrollment) batchId = enrollment.batchId;
        record = new Attendance({
          studentId: correction.userId,
          batchId,
          date,
          status: correction.requestedStatus || "present",
          method: "manual",
          markedBy: s.id,
        });
      }
      if (correction.requestedCheckInAt) record.checkInAt = correction.requestedCheckInAt;
      if (correction.requestedCheckOutAt) record.checkOutAt = correction.requestedCheckOutAt;
      if (correction.requestedStatus) record.status = correction.requestedStatus;
      if (record.checkInAt) {
        if (!record.status || record.status === "absent") record.status = "present";
        record.markedBy = s.id;
        record.method = record.method || "manual";
      }
      if (record.checkInAt && record.checkOutAt) {
        record.workedMinutes = computeWorkedMinutes(record.checkInAt, record.checkOutAt);
      }
      record.notes = [record.notes, `Corrected by HR (${correction.kind.replace(/_/g, " ")})`].filter(Boolean).join(" · ");
      await record.save();
      if (!correction.originalRecord) {
        correction.originalRecord = previous || undefined;
      }
      await AttendanceEvent.create({
        userId: correction.userId,
        attendanceId: record._id,
        batchId: record.batchId,
        date,
        type: "correction",
        source: "correction",
        previous,
        next: attendanceSnapshot(record),
        reason: correction.reason,
        actorId: s.id,
        correlationId,
      });
      await audit(
        s,
        "attendance.correction_approved",
        "Attendance",
        record._id.toString(),
        { correctionId: id, userId: correction.userId.toString(), previous, next: attendanceSnapshot(record) },
        ip,
        { correlationId, sourceModule: "corrections" }
      );
    }

    await correction.save();
    await audit(s, "attendance.correction_reviewed", "AttendanceCorrection", id, { status: parsed.data.status, note: parsed.data.reviewNote || null }, ip, { correlationId, sourceModule: "corrections" });

    await notifyUser(correction.userId.toString(), {
      title: parsed.data.status === "approved" ? "Attendance correction approved" : "Attendance correction rejected",
      body:
        parsed.data.status === "approved"
          ? `HR approved your correction request for ${new Date(correction.date).toISOString().slice(0, 10)}.`
          : `HR rejected your correction request for ${new Date(correction.date).toISOString().slice(0, 10)}.${parsed.data.reviewNote ? ` Note: ${parsed.data.reviewNote}` : ""}`,
      link: "/student/attendance",
      type: "correction",
      email: true,
    });

    return ok({ item: correction });
  } catch (e) {
    return handleApiError(e);
  }
}
