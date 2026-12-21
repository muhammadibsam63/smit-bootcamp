import { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { scanAttendanceSession, AttendanceSessionError } from "@/lib/attendance-session";

/**
 * Student/Mentor/Staff scans the HR-displayed QR. Identity comes from the
 * secure session; backend decides check-in vs check-out automatically.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!["student", "mentor", "staff"].includes(s.role))
      return fail("Only students, mentors and staff can scan the HR attendance QR.", 403);
    const rl = consumeRateLimit(`qr:session-scan:${s.id}:${clientIp(req)}`, 30, 60_000);
    if (!rl.allowed) return fail("Too many scans. Please slow down and try again shortly.", 429);
    const parsed = z
      .object({ payload: z.string().min(5).max(340), requestId: z.string().min(8).max(80) })
      .safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR payload is missing or invalid.", 400);
    return ok(await scanAttendanceSession(s, parsed.data.payload, parsed.data.requestId, { ip: clientIp(req) }));
  } catch (e) {
    if (e instanceof AttendanceSessionError) {
      return Response.json({ success: false, error: e.message, code: e.code, data: e.data ?? null }, { status: e.status });
    }
    return handleApiError(e);
  }
}
