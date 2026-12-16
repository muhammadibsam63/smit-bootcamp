import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "certificates.manage")) return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    const body = await req.json();
    const item = await Certificate.findByIdAndUpdate(id, body, { new: true });
    if (!item) return fail("Not found", 404);
    await audit(s, "certificate.updated", "Certificate", id, body);
    return ok(item);
  } catch (e) { return handleApiError(e); }
}