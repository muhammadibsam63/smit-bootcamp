import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { QRChallenge } from "@/lib/models/AttendanceEvents";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { generateChallenge, signQrChallenge } from "@/lib/auth/tokens";
import { audit } from "@/lib/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { Attendance } from "@/lib/models/Attendance";
import { getPolicy } from "@/lib/attendance-server";
import { dayStartInTz } from "@/lib/attendance";
import { canCheckOut, checkoutState, nextQrAction } from "@/lib/attendance-rules";

const TTL_SECONDS = 45;

/**
 * Issues a fresh one-time QR challenge for the signed-in user.
 * The QR payload contains only a random challenge id and its HMAC signature — no name,
 * no email, no password, no database id and no reusable token.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const ip = clientIp(req);
    const rl = consumeRateLimit(`qr:challenge:${s.id}`, 30, 60_000);
    if (!rl.allowed) return fail(`Please wait ${rl.retryAfterSeconds} seconds before generating another QR code.`, 429);

    await connectDB();
    const now = new Date();
    const { policy } = await getPolicy();
    const date = dayStartInTz(now, policy.timezone);
    const existing = await Attendance.findOne({ studentId: s.id, date });
    const action = nextQrAction(existing);
    if (action === "complete") return fail("Attendance is already complete for today (checked in and out).", 409);
    let checkout: ReturnType<typeof checkoutState> | null = null;
    if (action === "check_out") {
      const check = canCheckOut(existing, now, policy.minWorkedMinutes);
      checkout = checkoutState(existing, now, policy.minWorkedMinutes, policy.timezone);
      if (!check.ok) {
        return fail(checkout.message || check.reason || "Check-out is not available yet.", 409);
      }
    }
    // Revoke any previous challenge that is still active so only the latest QR works.
    await QRChallenge.updateMany(
      { userId: s.id, consumedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: now } },
      { $set: { revokedAt: now } }
    );
    const challenge = generateChallenge();
    const expiresAt = new Date(now.getTime() + TTL_SECONDS * 1000);
    await QRChallenge.create({ challenge, userId: s.id, expiresAt });
    const payload = signQrChallenge(challenge);

    await audit(s, "qr.challenge_issued", "QRChallenge", challenge.slice(0, 8), { expiresAt: expiresAt.toISOString() }, ip, {
      sourceModule: "qr",
    });

    return ok({
      payload,
      expiresAt: expiresAt.toISOString(),
      ttlSeconds: TTL_SECONDS,
      action,
      checkout,
    });
  } catch (e) {
    return handleApiError(e);
  }
}
