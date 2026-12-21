import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { repairUserPermissions } from "@/lib/auth/repair-permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { clientIp } from "@/lib/rate-limit";

const bodySchema = z.object({ userId: z.string().optional() }).optional();

/**
 * HR-only, idempotent: fill missing role-profile permissions on existing
 * accounts, strip forbidden keys (attendance.qr.scan / users.* on non-HR),
 * preserve custom extras. Never changes roles. Safe to run repeatedly.
 */
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" || !hasPermission(s, "users.update")) {
      return fail("Only HR can repair user permissions.", 403);
    }
    const parsed = bodySchema.safeParse(await req.json().catch(() => undefined));
    if (!parsed.success) return fail("Invalid input", 400);
    await connectDB();
    const summary = await repairUserPermissions(s, { userId: parsed.data?.userId, ip: clientIp(req) });
    return ok(summary);
  } catch (e) {
    return handleApiError(e);
  }
}
