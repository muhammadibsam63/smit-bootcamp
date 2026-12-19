import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { getQrState, rotateQrSession, serializeQrSession } from "@/lib/attendance-qr";

const ISSUER_ROLES = ["hr", "staff", "mentor"];

function baseUrl(req: NextRequest) {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}

/**
 * Issues a brand-new single-use attendance QR token and replaces the issuer's
 * previous active token. The QR payload holds only a random token inside the
 * portal scan URL, so it contains no personal data.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!ISSUER_ROLES.includes(s.role)) return fail("Forbidden", 403);
    const rl = consumeRateLimit(`qr:rotate:${s.id}`, 40, 60_000);
    if (!rl.allowed) return fail(`Please wait ${rl.retryAfterSeconds} seconds before generating another QR code.`, 429);

    const doc = await rotateQrSession(s.id);
    await audit(s, "qr.session_rotated", "AttendanceQrSession", String(doc._id).slice(-6), { expiresAt: new Date(doc.expiresAt).toISOString() }, clientIp(req), {
      sourceModule: "qr",
    }).catch(() => {});

    return ok({ ...serializeQrSession(doc, baseUrl(req), s.name), expiresInMinutes: Math.round((new Date(doc.expiresAt).getTime() - Date.now()) / 60000) }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}

/** Live state for the HR QR screen: active session, today's counters, recent QR scans. */
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!ISSUER_ROLES.includes(s.role)) return fail("Forbidden", 403);
    const state = await getQrState({ issuedBy: s.id, baseUrl: baseUrl(req), issuerName: s.name });
    return ok(state);
  } catch (e) {
    return handleApiError(e);
  }
}
