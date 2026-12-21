import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz, formatTimeInZone } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";

function csvCell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralize spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(headers: string[], rows: Record<string, unknown>[]) {
  const lines = [headers.join(",")];
  for (const row of rows) lines.push(headers.map((h) => csvCell(row[h])).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

/** Attendance reports — all rows come from real database records. */
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "reports.view")) return fail("Forbidden", 403);
    const url = new URL(req.url);
    const sp = url.searchParams;
    const format = sp.get("format") || "json";
    if (format === "csv" && s.role !== "hr" && !hasPermission(s, "reports.export")) return fail("You do not have permission to export reports.", 403);

    await connectDB();
    const { policy } = await getPolicy();
    const tz = policy.timezone;
    const type = sp.get("type") || "attendance";
    const role = sp.get("role") || "";
    const batchId = sp.get("batchId") || "";
    const status = sp.get("status") || "";
    const q = (sp.get("q") || "").trim().toLowerCase();
    const toKey = sp.get("to") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("to")!) ? sp.get("to")! : new Date().toISOString().slice(0, 10);
    const fromKey = sp.get("from") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("from")!) ? sp.get("from")! : new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    const fromDate = dayStartInTz(new Date(`${fromKey}T12:00:00Z`), tz);
    const toDate = new Date(dayStartInTz(new Date(`${toKey}T12:00:00Z`), tz).getTime() + 24 * 3600 * 1000 - 1);

    let rows: Record<string, unknown>[] = [];
    let label = "Attendance report";

    if (type === "corrections") {
      label = "Attendance correction report";
      const items = await AttendanceCorrection.find({ createdAt: { $gte: fromDate, $lte: toDate } })
        .populate("userId", "name email role")
        .populate("reviewedBy", "name")
        .sort({ createdAt: -1 })
        .limit(3000)
        .lean();
      rows = items.map((c: any) => ({
        date: new Date(c.date).toISOString().slice(0, 10),
        name: c.userId?.name || "",
        email: c.userId?.email || "",
        role: c.userId?.role || "",
        kind: c.kind,
        requestedStatus: c.requestedStatus || "",
        requestedCheckIn: c.requestedCheckInAt ? formatTimeInZone(c.requestedCheckInAt, tz) : "",
        requestedCheckOut: c.requestedCheckOutAt ? formatTimeInZone(c.requestedCheckOutAt, tz) : "",
        reason: c.reason,
        status: c.status,
        reviewedBy: c.reviewedBy?.name || "",
        reviewNote: c.reviewNote || "",
        createdAt: new Date(c.createdAt).toISOString(),
      }));
    } else if (type === "manual") {
      label = "Manual attendance modification report";
      const items = await AttendanceEvent.find({ source: "manual_hr", date: { $gte: fromDate, $lte: toDate } })
        .populate("userId", "name email role")
        .populate("actorId", "name email role")
        .sort({ createdAt: -1 })
        .limit(3000)
        .lean();
      rows = items.map((e: any) => ({
        date: new Date(e.date).toISOString().slice(0, 10),
        name: e.userId?.name || "",
        email: e.userId?.email || "",
        role: e.userId?.role || "",
        previousStatus: (e.previous as any)?.status || "",
        newStatus: (e.next as any)?.status || "",
        previousCheckIn: (e.previous as any)?.checkInAt ? formatTimeInZone((e.previous as any).checkInAt, tz) : "",
        newCheckIn: (e.next as any)?.checkInAt ? formatTimeInZone((e.next as any).checkInAt, tz) : "",
        previousCheckOut: (e.previous as any)?.checkOutAt ? formatTimeInZone((e.previous as any).checkOutAt, tz) : "",
        newCheckOut: (e.next as any)?.checkOutAt ? formatTimeInZone((e.next as any).checkOutAt, tz) : "",
        reason: e.reason || "",
        source: "Manual HR",
        changedBy: e.actorId?.name || "",
        changedAt: new Date(e.createdAt).toISOString(),
      }));
    } else {
      // Attendance rows (supports late, leave and other status filters).
      if (type === "late") label = "Late arrival report";
      else if (type === "leave") label = "Leave report";
      else if (type === "daily") label = "Daily attendance report";
      else if (type === "weekly") label = "Weekly attendance report";
      else if (type === "monthly") label = "Monthly attendance report";
      else if (type === "batch") label = "Batch attendance report";
      else if (type === "bootcamp") label = "Bootcamp attendance report";
      else if (type === "staff") { label = "Staff attendance report"; }
      else if (type === "mentor") { label = "Mentor attendance report"; }

      const userFilter: Record<string, any> = {};
      if (role) userFilter.role = role;
      if (type === "staff") userFilter.role = "staff";
      if (type === "mentor") userFilter.role = "mentor";
      const users = await User.find(userFilter).select("_id name email role").lean();
      const userMap = new Map(users.map((u: any) => [String(u._id), u]));

      const filter: Record<string, any> = { date: { $gte: fromDate, $lte: toDate } };
      if (batchId) filter.batchId = batchId;
      if (status) filter.status = status;
      else if (type === "late") filter.status = "late";
      else if (type === "leave") filter.status = "leave";
      if (role || type === "staff" || type === "mentor") filter.studentId = { $in: users.map((u: any) => u._id) };

      const items = await Attendance.find(filter)
        .populate("studentId", "name email role")
        .populate("batchId", "name code")
        .populate("markedBy", "name")
        .sort({ date: -1 })
        .limit(5000)
        .lean();

      rows = items.map((a: any) => {
        const u = a.studentId || userMap.get(String(a.studentId));
        return {
          date: new Date(a.date).toISOString().slice(0, 10),
          name: u?.name || "",
          email: u?.email || "",
          role: u?.role || "",
          batch: a.batchId?.name || "",
          status: a.status,
          checkIn: a.checkInAt ? formatTimeInZone(a.checkInAt, tz) : "",
          checkOut: a.checkOutAt ? formatTimeInZone(a.checkOutAt, tz) : "",
          workedMinutes: a.workedMinutes ?? "",
          method: a.method || "",
          markedBy: a.markedBy?.name || "",
          notes: a.notes || "",
        };
      });
    }

    if (q) {
      rows = rows.filter((r) => Object.values(r).some((v) => String(v ?? "").toLowerCase().includes(q)));
    }

    if (format === "csv") {
      const headers = rows.length > 0 ? Object.keys(rows[0]) : ["date", "name", "email", "role", "status"];
      const csv = toCsv(headers, rows);
      await audit(s, "report.exported", "Report", type, { from: fromKey, to: toKey, type, role: role || "all", batchId: batchId || null, rows: rows.length, format: "csv" }, clientIp(req), { sourceModule: "reports" });
      const filename = `${type}-attendance-${fromKey}-to-${toKey}.csv`;
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Summary totals for the report view.
    const statusTotals: Record<string, number> = {};
    rows.forEach((r) => {
      const st = String(r.status ?? "unknown");
      statusTotals[st] = (statusTotals[st] || 0) + 1;
    });

    return ok({ label, type, from: fromKey, to: toKey, rows, total: rows.length, statusTotals });
  } catch (e) {
    return handleApiError(e);
  }
}
