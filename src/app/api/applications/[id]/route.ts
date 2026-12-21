import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Application } from "@/lib/models/Admissions";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "admissions.manage")) return fail("Forbidden", 403); const { id } = await params; await connectDB(); const item = await Application.findById(id); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession(); if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "admissions.manage")) return fail("Forbidden", 403);
    const { id } = await params; await connectDB();
    const body = await req.json();
    const item = await Application.findById(id);
    if (!item) return fail("Not found", 404);
    if (body.status && body.status !== item.status) { item.history.push({ status: body.status, at: new Date(), by: s.id as any, note: body.note }); item.status = body.status; }
    if (body.assignedTo) item.assignedTo = body.assignedTo;
    if (body.notes) item.notes = body.notes;
    await item.save();
    await audit(s, "application.updated", "Application", id, { status: body.status });
    return ok(item);
  } catch (e) { return handleApiError(e); }
}