import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { SignJWT, jwtVerify } from "jose";
import { dayStartInTz, tzDateKey } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";

const SECRET = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-in-production-please-32chars");

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "staff" && s.role !== "mentor") return fail("Forbidden", 403);
    await connectDB();
    const { policy } = await getPolicy();
    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);
    const dateKey = tzDateKey(now, policy.timezone);
    const expiresInMinutes = 10;
    const expiresAt = new Date(now.getTime() + expiresInMinutes * 60 * 1000);
    const token = await new SignJWT({ type: "attendance-qr", hrId: s.id, role: s.role, date: dateKey })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${expiresInMinutes}m`)
      .sign(SECRET);
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
    const url = `${baseUrl}/student/attendance/scan?token=${encodeURIComponent(token)}`;
    return ok({ token, expiresAt: expiresAt.toISOString(), expiresInMinutes, url, issuer: s.name });
  } catch (e) { return handleApiError(e); }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    if (!token) return fail("Token required", 400);
    const { payload } = await jwtVerify(token, SECRET);
    if (payload.type !== "attendance-qr") return fail("Invalid token", 400);
    return ok({ valid: true, hrId: payload.hrId, date: payload.date, expiresAt: payload.exp ? new Date((payload.exp as number) * 1000).toISOString() : null });
  } catch {
    return fail("Invalid or expired token", 400);
  }
}