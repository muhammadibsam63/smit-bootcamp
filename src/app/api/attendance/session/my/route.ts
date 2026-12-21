import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { consumeRateLimit } from "@/lib/rate-limit";
import { myAttendanceData, AttendanceSessionError } from "@/lib/attendance-session";

/** Own attendance status/history for Student/Mentor/Staff. No personal QR. */
export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!["student", "mentor", "staff"].includes(s.role))
      return fail("Only students, mentors and staff have a personal attendance page.", 403);
    const rl = consumeRateLimit(`qr:my-attendance:${s.id}`, 120, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);
    return ok(await myAttendanceData(s));
  } catch (e) {
    if (e instanceof AttendanceSessionError) return fail(e.message, e.status);
    return handleApiError(e);
  }
}
