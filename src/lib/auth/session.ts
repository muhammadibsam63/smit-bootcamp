import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Session } from "@/lib/models/Session";
import { User } from "@/lib/models/User";

const COOKIE_NAME = "smit_session";
const SECRET = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-in-production-please-32chars");

export interface SessionUser { id: string; email: string; name: string; role: "hr" | "staff" | "mentor" | "student"; permissions: string[]; permissionsCustomized?: boolean; }

export async function createSession(user: SessionUser, meta?: { ip?: string; userAgent?: string }) {
  await connectDB();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  await Session.create({ userId: user.id, tokenHash, expiresAt, ip: meta?.ip, userAgent: meta?.userAgent });
  const jwt = await new SignJWT({ sid: tokenHash, uid: user.id }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("7d").sign(SECRET);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, jwt, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt });
  return token;
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  try {
    const { payload } = await jwtVerify(cookie.value, SECRET);
    const sid = payload.sid as string;
    const uid = payload.uid as string;
    await connectDB();
    const sess = await Session.findOne({ tokenHash: sid, userId: uid, revoked: false });
    if (!sess) return null;
    if (sess.expiresAt < new Date()) return null;
    const user = await User.findById(uid);
    if (!user || user.status !== "active" || user.deletedAt) return null;
    return { id: user._id.toString(), email: user.email, name: user.name, role: user.role, permissions: user.permissions || [], permissionsCustomized: !!user.permissionsCustomized };
  } catch { return null; }
}

export async function getCurrentSessionHash(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const cookie = cookieStore.get(COOKIE_NAME);
    if (!cookie?.value) return null;
    const { payload } = await jwtVerify(cookie.value, SECRET);
    return (payload.sid as string) || null;
  } catch { return null; }
}

export async function destroySession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  if (cookie?.value) {
    try {
      const { payload } = await jwtVerify(cookie.value, SECRET);
      const sid = payload.sid as string;
      await connectDB();
      await Session.updateOne({ tokenHash: sid }, { revoked: true });
    } catch {}
  }
  cookieStore.delete(COOKIE_NAME);
}

export async function requireSession() {
  const s = await getSession();
  if (!s) throw new Error("UNAUTHENTICATED");
  return s;
}

/** Revokes every active session for a user (except optionally the current one). */
export async function revokeUserSessions(userId: string, exceptHash?: string | null) {
  await connectDB();
  const filter: Record<string, unknown> = { userId, revoked: false };
  if (exceptHash) filter.tokenHash = { $ne: exceptHash };
  const res = await Session.updateMany(filter, { $set: { revoked: true } });
  return res.modifiedCount;
}