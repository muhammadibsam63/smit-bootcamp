import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { issuePersonalQr, myQrData, PersonalQrError } from "@/lib/personal-qr";

/**
 * Issues a fresh one-time personal QR for the signed-in Student/Staff/Mentor
 * (HR has no personal QR — HR scans) and returns the My-QR page data with it.
 * The payload contains only a random challenge id and its HMAC signature.
 */
export async function POST(req: NextRequest) {
  let session: Awaited<ReturnType<typeof getSession>> = null;
  try {
    const s = await getSession();
    session = s;
    if (!s) return fail("Unauthenticated", 401);
    const rl = consumeRateLimit(`qr:challenge:${s.id}`, 30, 60_000);
    if (!rl.allowed) return fail(`Please wait ${rl.retryAfterSeconds} seconds before generating another QR code.`, 429);

    const issued = await issuePersonalQr(s, { ip: clientIp(req) });
    const mine = await myQrData(s);
    return ok({ ...issued, ...mine });
  } catch (e) {
    if (e instanceof PersonalQrError) {
      // Attach checkout state (and My-QR data when available) so the page can
      // still render profile/today/history on complete / too-early / ineligible.
      let data: Record<string, unknown> = { ...(e.data ?? {}) };
      try {
        if (session && session.role !== "hr") data = { ...data, ...(await myQrData(session)) };
      } catch {
        // Keep the original error response.
      }
      if (Object.keys(data).length > 0) {
        return NextResponse.json({ success: false, error: e.message, code: e.code, data }, { status: e.status });
      }
      return fail(e.message, e.status);
    }
    return handleApiError(e);
  }
}
