import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { confirmScan, PersonalQrError } from "@/lib/personal-qr";

/**
 * HR-only explicit confirmation after a scan preview. Revalidates the QR and
 * the attendance state, atomically consumes the challenge and records
 * check-in / check-out. The expected action must still match current state.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can scan attendance QR codes.", 403);
    const rl = consumeRateLimit(`qr:confirm:${s.id}:${clientIp(req)}`, 90, 60_000);
    if (!rl.allowed) return fail("Too many scans. Please slow down and try again shortly.", 429);

    const parsed = z
      .object({ payload: z.string().min(5).max(300), action: z.enum(["check_in", "check_out"]) })
      .safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR payload or action is missing or invalid.", 400);

    return ok(await confirmScan(s, parsed.data.payload, parsed.data.action, { ip: clientIp(req) }));
  } catch (e) {
    if (e instanceof PersonalQrError) {
      if (e.data && Object.keys(e.data).length > 0) {
        return NextResponse.json({ success: false, error: e.message, data: e.data }, { status: e.status });
      }
      return fail(e.message, e.status);
    }
    return handleApiError(e);
  }
}
