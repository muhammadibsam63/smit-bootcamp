import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Assignment } from "@/lib/models/Assignments";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { assignmentSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const { searchParams } = new URL(req.url); const batchId = searchParams.get("batchId"); const filter: any = {}; if (s.role === "student") { const enr = await Enrollment.findOne({ studentId: s.id, status: "active" }).sort({ createdAt: -1 }); if (!enr) return ok({ items: [] }); filter.batchId = enr.batchId; filter.status = "published"; } else if (batchId) filter.batchId = batchId; const items = await Assignment.find(filter).sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && s.role !== "mentor" && !hasPermission(s, "assignments.manage")) return fail("Forbidden", 403); const body = await req.json(); const parsed = assignmentSchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const data: any = { ...parsed.data, createdBy: s.id, status: parsed.data.status || "published" }; if (data.dueDate) data.dueDate = new Date(data.dueDate); const item = await Assignment.create(data); // notify enrolled students when published
 if (item.status === "published") {
   try {
     const { Enrollment } = await import("@/lib/models/Academic");
     const { Notification } = await import("@/lib/models/Communication");
     const enrollments = await Enrollment.find({ batchId: item.batchId, status: "active" }).select("studentId").lean();
     if (enrollments.length) {
       await Notification.insertMany(enrollments.map((e: any) => ({ userId: e.studentId, title: "New assignment", body: `"${item.title}" has been published for your batch.`, link: "/student/assignments", read: false })));
     }
   } catch { /* notification failure should not block assignment creation */ }
 }
 return ok(item, 201); } catch (e) { return handleApiError(e); } }