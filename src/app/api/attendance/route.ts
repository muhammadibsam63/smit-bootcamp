import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStart } from "@/lib/attendance";

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const studentId = searchParams.get("studentId");
    const date = searchParams.get("date");
    const filter: any = {};
    if (batchId) filter.batchId = batchId;
    if (studentId) filter.studentId = studentId;
    if (date) filter.date = dayStart(date);
    if (s.role === "student") filter.studentId = s.id;
    const items = await Attendance.find(filter)
      .populate("studentId", "name email role")
      .populate("batchId", "name code")
      .sort({ date: -1, createdAt: -1 })
      .limit(500);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "mentor" && s.role !== "staff") return fail("Forbidden", 403);
    await connectDB();
    const body = await req.json();
    const records = Array.isArray(body) ? body : [body];
    const created = [];
    for (const r of records) {
      if (!r.studentId || !r.date || !r.status) continue;
      const date = dayStart(r.date);
      const item = await Attendance.findOneAndUpdate(
        { batchId: r.batchId || undefined, studentId: r.studentId, date },
        {
          $set: { status: r.status, markedBy: s.id, method: "manual", ...(r.notes !== undefined ? { notes: r.notes } : {}) },
          $setOnInsert: { batchId: r.batchId || undefined, studentId: r.studentId, date },
        },
        { upsert: true, new: true }
      );
      created.push(item);
    }
    return ok({ items: created }, 201);
  } catch (e) { return handleApiError(e); }
}
