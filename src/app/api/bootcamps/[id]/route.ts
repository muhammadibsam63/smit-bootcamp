import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Bootcamp } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const { id } = await params; await connectDB(); const item = await Bootcamp.findById(id); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    const body = await req.json();
    const item = await Bootcamp.findByIdAndUpdate(id, body, { new: true });
    if (!item) return fail("Not found", 404);
    await audit(s, "bootcamp.updated", "Bootcamp", id);
    return ok(item);
  } catch (e) { return handleApiError(e); }
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    await Bootcamp.findByIdAndDelete(id);
    await audit(s, "bootcamp.deleted", "Bootcamp", id);
    return ok({ deleted: true });
  } catch (e) { return handleApiError(e); }
}