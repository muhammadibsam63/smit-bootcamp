import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Assignment } from "@/lib/models/Assignments";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { assignmentSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { z } from "zod";

const patchSchema = assignmentSchema.partial();

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); const { id } = await params; await connectDB(); const item = await Assignment.findById(id); if (!item) return fail("Not found", 404); if (s.role === "student" && item.status !== "published") return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "mentor" && !hasPermission(s, "assignments.manage")) return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const before = await Assignment.findById(id);
    if (!before) return fail("Not found", 404);
    const data: any = { ...parsed.data };
    if (data.dueDate) data.dueDate = new Date(data.dueDate);
    const item = await Assignment.findByIdAndUpdate(id, data, { returnDocument: "after" });
    if (!item) return fail("Not found", 404);
    // notify enrolled students when an assignment becomes published (or is republished)
    if (before.status !== "published" && item.status === "published") {
      try {
        const { Enrollment } = await import("@/lib/models/Academic");
        const { Notification } = await import("@/lib/models/Communication");
        const enrollments = await Enrollment.find({ batchId: item.batchId, status: "active" }).select("studentId").lean();
        if (enrollments.length) {
          await Notification.insertMany(enrollments.map((e: any) => ({ userId: e.studentId, title: "Assignment updated", body: `\"${item.title}\" is now available for your batch.`, link: "/student/assignments", read: false })));
        }
      } catch { /* ignore */ }
    }
    return ok(item);
  } catch (e) { return handleApiError(e); }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "mentor" && !hasPermission(s, "assignments.manage")) return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    const item = await Assignment.findById(id);
    if (!item) return fail("Not found", 404);
    await Assignment.findByIdAndDelete(id);
    // notify enrolled students that the assignment was removed
    try {
      const { Enrollment } = await import("@/lib/models/Academic");
      const { Notification } = await import("@/lib/models/Communication");
      const enrollments = await Enrollment.find({ batchId: item.batchId, status: "active" }).select("studentId").lean();
      if (enrollments.length) {
        await Notification.insertMany(enrollments.map((e: any) => ({ userId: e.studentId, title: "Assignment removed", body: `\"${item.title}\" is no longer available.`, link: "/student/assignments", read: false })));
      }
    } catch { /* ignore */ }
    return ok({ deleted: true });
  } catch (e) { return handleApiError(e); }
}
