import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Session } from "@/lib/models/Session";
import { getSession, getCurrentSessionHash } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const currentHash = await getCurrentSessionHash();
    const sessions = await Session.find({ userId: s.id, revoked: false, expiresAt: { $gt: new Date() } })
      .select("ip userAgent createdAt expiresAt tokenHash").sort({ createdAt: -1 }).limit(20).lean();
    const items = sessions.map((x: any) => ({
      id: String(x._id), ip: x.ip || "Unknown", userAgent: x.userAgent || "Unknown device",
      createdAt: x.createdAt, expiresAt: x.expiresAt, current: x.tokenHash === currentHash,
    }));
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const body = await req.json().catch(() => ({}));
    await connectDB();
    const currentHash = await getCurrentSessionHash();
    if (body.id === "others") {
      const result = await Session.updateMany({ userId: s.id, revoked: false, tokenHash: { $ne: currentHash || "" } }, { $set: { revoked: true } });
      return ok({ revoked: result.modifiedCount });
    }
    if (!body.id) return fail("Session id is required", 400);
    const target = await Session.findOne({ _id: body.id, userId: s.id });
    if (!target) return fail("Session not found", 404);
    if (target.tokenHash === currentHash) return fail("Use Sign out to end your current session.", 400);
    target.revoked = true;
    await target.save();
    return ok({ revoked: 1 });
  } catch (e) { return handleApiError(e); }
}
