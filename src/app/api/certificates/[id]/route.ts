import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

const revokeSchema = z.object({ revoked: z.literal(true), revokedReason: z.string().trim().min(5, "Give a clear reason for revoking the certificate").max(500) });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "certificates.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    const parsed = revokeSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const item = await Certificate.findById(id);
    if (!item) return fail("Not found", 404);
    if (item.revoked) return fail("This certificate is already revoked.", 409);
    item.revoked = true;
    item.revokedReason = parsed.data.revokedReason;
    await item.save();
    await audit(s, "certificate.revoked", "Certificate", id, { certificateId: item.certificateId, reason: parsed.data.revokedReason });
    return ok({ item });
  } catch (e) {
    return handleApiError(e);
  }
}
