import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { markManualBatch } from "@/lib/attendance-service";
import { newCorrelationId } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const studentId = searchParams.get("studentId");
    const status = searchParams.get("status");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const date = searchParams.get("date");
    const filter: Record<string, any> = {};
    if (batchId) filter.batchId = batchId;
    if (status) filter.status = status;
    if (date) filter.date = dayStartInTz(new Date(`${date}T12:00:00Z`));
    if (from || to) {
      filter.date = filter.date || {};
      if (from) filter.date.$gte = dayStartInTz(new Date(`${from}T12:00:00Z`));
      if (to) filter.date.$lte = dayStartInTz(new Date(`${to}T12:00:00Z`));
    }
    if (studentId) {
      // Students can only ever read their own records (prevents IDOR).
      if (s.role === "student" && studentId !== s.id) return fail("Forbidden", 403);
      filter.studentId = studentId;
    }
    if (s.role === "student") filter.studentId = s.id;
    else if (s.role !== "hr" && !hasPermission(s, "attendance.read") && !hasPermission(s, "attendance.mark")) {
      return fail("Forbidden", 403);
    }
    const items = await Attendance.find(filter)
      .populate("studentId", "name email role")
      .populate("batchId", "name code")
      .sort({ date: -1, createdAt: -1 })
      .limit(500);
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}

/** Backwards-compatible manual marking endpoint (delegates to the audited service). */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "attendance.mark")) return fail("You do not have permission to mark attendance.", 403);
    const body = await req.json();
    const records = Array.isArray(body) ? body : [body];
    const first = records[0] || {};
    const dateKey = first.date ? new Date(first.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const mapped = records
      .filter((r: any) => r?.studentId && r?.status)
      .map((r: any) => ({
        userId: String(r.studentId),
        status: r.status === "excused" ? "leave" : r.status,
        checkInTime: r.checkInTime || undefined,
        checkOutTime: r.checkOutTime || undefined,
        reason: r.notes || r.reason || undefined,
      }));
    if (mapped.length === 0) return fail("No valid attendance records in request.", 400);
    const result = await markManualBatch(
      s,
      { date: dateKey, batchId: first.batchId || undefined, records: mapped },
      { ip: clientIp(req), correlationId: newCorrelationId() }
    );
    if (result.updated === 0) return fail(result.errors[0]?.error || "Could not save attendance.", 400);
    return ok({ items: result.items, errors: result.errors }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
