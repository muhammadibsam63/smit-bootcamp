import { NextRequest } from "next/server";
import { z } from "zod";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Batch, Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

async function loadBatchAccess(id: string) {
  if (!isValidObjectId(id)) return { error: fail("Not found", 404) as any };
  const batch = await Batch.findById(id).populate("mentorIds", "name email").lean() as any;
  if (!batch) return { error: fail("Batch not found.", 404) as any };
  return { batch };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role === "student") return fail("Forbidden", 403);
    await connectDB();
    const { id } = await params;
    const { batch, error } = await loadBatchAccess(id);
    if (error) return error;
    if (s.role === "mentor" && !(batch.mentorIds || []).some((m: any) => String(m._id || m) === s.id)) return fail("Forbidden", 403);
    if (s.role === "staff" && !hasPermission(s, "academic.manage") && !hasPermission(s, "users.read")) return fail("Forbidden", 403);

    const enrollments = await Enrollment.find({ batchId: batch._id, status: "active" })
      .populate("studentId", "name email status emailVerified profile")
      .sort({ enrolledAt: 1 })
      .lean();
    const enrolled = enrollments.filter((e: any) => e.studentId).map((e: any) => ({
      _id: e.studentId._id,
      name: e.studentId.name,
      email: e.studentId.email,
      status: e.studentId.status,
      emailVerified: e.studentId.emailVerified,
      profile: e.studentId.profile || {},
      enrolledAt: e.enrolledAt,
    }));
    const enrolledIds = enrolled.map((e: any) => e._id);

    const otherActive = await Enrollment.find({ studentId: { $nin: enrolledIds }, status: "active" }).select("studentId batchId").lean();
    const otherMap = new Map<string, string>();
    otherActive.forEach((e: any) => otherMap.set(String(e.studentId), String(e.batchId)));

    const availableRaw = await User.find({
      role: "student", status: "active",
      email: { $not: /@smitbootcamp\.local$/i },
      deletedAt: { $exists: false },
      _id: { $nin: enrolledIds },
    }).select("name email status emailVerified").sort({ name: 1 }).limit(300).lean();
    const available = availableRaw.map((u: any) => ({ ...u, currentBatchId: otherMap.get(String(u._id)) || null }));

    return ok({ batch, enrolled, available, capacity: batch.capacity ?? null });
  } catch (e) {
    return handleApiError(e);
  }
}

const bodySchema = z.object({
  action: z.enum(["enroll", "remove"]),
  studentIds: z.array(z.string()).min(1).max(200),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const { batch, error } = await loadBatchAccess(id);
    if (error) return error;
    if (batch.status === "archived") return fail("This batch is archived. Restore it before changing enrollment.", 409);

    const ids = Array.from(new Set(parsed.data.studentIds)).filter((sid) => isValidObjectId(sid));
    if (ids.length === 0) return fail("Select at least one student.", 400);
    const results: { studentId: string; status: string; message?: string }[] = [];

    if (parsed.data.action === "enroll") {
      const students = await User.find({ _id: { $in: ids }, role: "student", status: "active", deletedAt: { $exists: false } }).select("_id name email").lean();
      const studentMap = new Map(students.map((u: any) => [String(u._id), u]));
      const currentCount = await Enrollment.countDocuments({ batchId: batch._id, status: "active" });
      let slots = batch.capacity ? Math.max(0, batch.capacity - currentCount) : Infinity;

      for (const sid of ids) {
        if (!studentMap.has(sid)) { results.push({ studentId: sid, status: "failed", message: "Not an active student account." }); continue; }
        const existing = await Enrollment.findOne({ studentId: sid, batchId: batch._id });
        if (existing?.status === "active") { results.push({ studentId: sid, status: "skipped", message: "Already enrolled in this batch." }); continue; }
        if (slots <= 0) { results.push({ studentId: sid, status: "failed", message: "Batch capacity is full." }); continue; }

        // A student can belong to one active batch at a time. Close other active enrollments but keep their history.
        const others = await Enrollment.find({ studentId: sid, status: "active", batchId: { $ne: batch._id } });
        for (const other of others) {
          other.status = "withdrawn";
          other.history = [...(other.history || []), { status: "withdrawn", at: new Date(), by: s.id as any, note: `Transferred to ${batch.name}` }];
          await other.save();
        }
        if (existing) {
          existing.status = "active";
          existing.enrolledAt = new Date();
          existing.history = [...(existing.history || []), { status: "active", at: new Date(), by: s.id as any, note: "Enrolled by HR" }];
          await existing.save();
        } else {
          await Enrollment.create({ studentId: sid, batchId: batch._id, status: "active", history: [{ status: "active", at: new Date(), by: s.id, note: "Enrolled by HR" }] });
        }
        await User.updateOne({ _id: sid }, { $set: { batchId: batch._id } });
        await audit(s, "batch.student_enrolled", "Batch", batch._id.toString(), { studentId: sid, studentName: studentMap.get(sid)?.name, transferredFrom: others.map((o) => String(o.batchId)) });
        if (Number.isFinite(slots)) slots -= 1;
        results.push({ studentId: sid, status: "enrolled" });
      }
    } else {
      for (const sid of ids) {
        const existing = await Enrollment.findOne({ studentId: sid, batchId: batch._id });
        if (!existing || existing.status !== "active") { results.push({ studentId: sid, status: "skipped", message: "Not enrolled in this batch." }); continue; }
        existing.status = "withdrawn";
        existing.history = [...(existing.history || []), { status: "withdrawn", at: new Date(), by: s.id as any, note: "Removed from batch by HR" }];
        await existing.save();
        await User.updateOne({ _id: sid, batchId: batch._id }, { $unset: { batchId: 1 } });
        await audit(s, "batch.student_removed", "Batch", batch._id.toString(), { studentId: sid });
        results.push({ studentId: sid, status: "removed" });
      }
    }

    const completed = results.filter((r) => r.status === "enrolled" || r.status === "removed").length;
    return ok({ results, completed });
  } catch (e) {
    return handleApiError(e);
  }
}
