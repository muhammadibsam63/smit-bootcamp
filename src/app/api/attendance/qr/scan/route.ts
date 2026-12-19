import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { QRChallenge } from "@/lib/models/AttendanceEvents";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { previewScan, PersonalQrError } from "@/lib/personal-qr";

/**
 * HR-only scan PREVIEW. Validates a personal QR and reports who it belongs to
 * plus the recommended action. It does NOT consume the QR and does NOT record
 * attendance — HR confirms via POST /api/attendance/qr/confirm.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can scan attendance QR codes.", 403);
    const rl = consumeRateLimit(`qr:scan:${s.id}:${clientIp(req)}`, 90, 60_000);
    if (!rl.allowed) return fail("Too many scans. Please slow down and try again shortly.", 429);

    const parsed = z.object({ payload: z.string().min(5).max(300) }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR payload is missing or invalid.", 400);

    return ok(await previewScan(s, parsed.data.payload, { ip: clientIp(req) }));
  } catch (e) {
    if (e instanceof PersonalQrError) return fail(e.message, e.status);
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
