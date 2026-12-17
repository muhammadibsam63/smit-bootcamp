import { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { markManualBatch } from "@/lib/attendance-service";
import { newCorrelationId } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date (YYYY-MM-DD)."),
  batchId: z.string().optional(),
  records: z
    .array(
      z.object({
        userId: z.string().min(1),
        status: z.enum(["present", "absent", "late", "leave", "half_day", "pending", "holiday"]),
        checkInTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal("")),
        checkOutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal("")),
        reason: z.string().max(500).optional(),
      })
    )
    .min(1, "Select at least one user."),
});

/** HR manual attendance (single or bulk) with previous/new audit history. */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "attendance.mark")) return fail("You do not have permission to mark attendance.", 403);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const d = parsed.data;
    const correlationId = newCorrelationId();
    const result = await markManualBatch(
      s,
      {
        date: d.date,
        batchId: d.batchId,
        records: d.records.map((r) => ({
          userId: r.userId,
          status: r.status,
          checkInTime: r.checkInTime || undefined,
          checkOutTime: r.checkOutTime || undefined,
          reason: r.reason?.trim() || undefined,
        })),
      },
      { ip: clientIp(req), correlationId }
    );
    return ok(result, 201);
  } catch (e: any) {
    if (e?.message === "INVALID_DATE") return fail("Select a valid date.", 400);
    if (e?.message === "NO_RECORDS") return fail("Select at least one user.", 400);
    if (e?.message === "TOO_MANY_RECORDS") return fail("Too many records in one request (maximum 500).", 400);
    return handleApiError(e);
  }
}
