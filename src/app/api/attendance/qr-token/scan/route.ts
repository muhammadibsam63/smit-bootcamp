import { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { consumeQrToken, QrFlowError } from "@/lib/attendance-qr";

/**
 * Student-side QR scan endpoint.
 * The student must be signed in. The server validates and consumes the single-use
 * token, writes attendance, and rotates the HR QR session after success only.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Please sign in with your student account, then scan the QR code again.", 401);
    const ip = clientIp(req);
    const userLimit = consumeRateLimit(`qr:consume:${s.id}`, 20, 60_000);
    if (!userLimit.allowed) return fail(`Too many scan attempts. Please wait ${userLimit.retryAfterSeconds} seconds and try again.`, 429);
    const ipLimit = consumeRateLimit(`qr:consume:ip:${ip}`, 120, 60_000);
    if (!ipLimit.allowed) return fail(`Too many scan attempts from this device. Please wait ${ipLimit.retryAfterSeconds} seconds.`, 429);

    const parsed = z.object({ token: z.string().min(16).max(200) }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR token is missing or invalid. Scan the QR code shown by HR again.", 400);

    const result = await consumeQrToken({ user: s, rawToken: parsed.data.token, ip });
    return ok(result, 201);
  } catch (e) {
    if (e instanceof QrFlowError) return fail(e.message, e.status);
    return handleApiError(e);
  }
}
