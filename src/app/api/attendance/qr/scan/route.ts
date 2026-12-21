import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { QRChallenge } from "@/lib/models/AttendanceEvents";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { autoScan, PersonalQrError } from "@/lib/personal-qr";

/**
 * HR-only AUTOMATIC scan transaction. The backend decides check-in vs
 * check-out from today's state and records it in one atomic step — HR never
 * manually chooses. Duplicate scans cannot create duplicate records.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can scan attendance QR codes.", 403);
    const rl = consumeRateLimit(`qr:scan:${s.id}:${clientIp(req)}`, 90, 60_000);
    if (!rl.allowed) return fail("Too many scans. Please slow down and try again shortly.", 429);

    const parsed = z.object({ payload: z.string().min(5).max(300), station: z.string().trim().min(1).max(80).optional(), campusId: z.string().regex(/^[a-f0-9]{24}$/i).optional() }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR payload is missing or invalid.", 400);

    return ok(await autoScan(s, parsed.data.payload, { ip: clientIp(req), station: parsed.data.station, campusId: parsed.data.campusId }));
  } catch (e) {
    if (e instanceof PersonalQrError) {
      return Response.json({ success: false, error: e.message, code: e.code, data: e.data ?? null }, { status: e.status });
    }
    return handleApiError(e);
  }
}

/** Recent successful QR scans for the HR scanner history panel. HR only. */
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can scan attendance QR codes.", 403);
    const rl = consumeRateLimit(`qr:scan-history:${s.id}:${clientIp(req)}`, 120, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down and try again shortly.", 429);
    await connectDB();
    const items = await QRChallenge.find({ consumedAt: { $exists: true } })
      .sort({ consumedAt: -1 })
      .limit(25)
      .populate("userId", "name email role profile")
      .populate("consumedBy", "name role")
      .lean();
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}
