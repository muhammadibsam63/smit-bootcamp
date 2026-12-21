import { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import {
  controlAttendanceSession,
  createAttendanceSession,
  hrSessionDisplay,
  AttendanceSessionError,
} from "@/lib/attendance-session";

const oid = z.string().regex(/^[a-f0-9]{24}$/i);
const createSchema = z.object({
  campusId: oid.optional(),
  eligibleRoles: z.array(z.enum(["student", "mentor", "staff"])).min(1).max(3).optional(),
  eligibleBootcampIds: z.array(oid).max(50).optional(),
  eligibleBatchIds: z.array(oid).max(100).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  mode: z.string().trim().min(1).max(40).optional(),
});

/** HR QR Command Center: current session display + live monitoring. HR only. */
export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can manage attendance sessions.", 403);
    const rl = consumeRateLimit(`qr:session-display:${s.id}`, 240, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);
    return ok(await hrSessionDisplay(s));
  } catch (e) {
    if (e instanceof AttendanceSessionError) return fail(e.message, e.status);
    return handleApiError(e);
  }
}

/** Start an attendance session. HR only. */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can manage attendance sessions.", 403);
    const rl = consumeRateLimit(`qr:session-create:${s.id}:${clientIp(req)}`, 30, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);
    const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("Session settings are invalid.", 400);
    return ok(await createAttendanceSession(s, parsed.data, { ip: clientIp(req) }));
  } catch (e) {
    if (e instanceof AttendanceSessionError) return fail(e.message, e.status);
    return handleApiError(e);
  }
}

/** Pause / resume / end / regenerate. HR only. */
export async function PATCH(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can manage attendance sessions.", 403);
    const rl = consumeRateLimit(`qr:session-control:${s.id}:${clientIp(req)}`, 60, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);
    const parsed = z.object({ action: z.enum(["pause", "resume", "end", "regenerate"]) }).safeParse(
      await req.json().catch(() => ({}))
    );
    if (!parsed.success) return fail("Invalid session action.", 400);
    return ok(await controlAttendanceSession(s, parsed.data.action, { ip: clientIp(req) }));
  } catch (e) {
    if (e instanceof AttendanceSessionError) return fail(e.message, e.status);
    return handleApiError(e);
  }
}
