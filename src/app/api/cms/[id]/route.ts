import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { CmsPage } from "@/lib/models/CmsMedia";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const { id } = await params; await connectDB(); const item = await CmsPage.findById(id); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "cms.manage")) return fail("Forbidden", 403); const { id } = await params; await connectDB(); const body = await req.json(); const item = await CmsPage.findByIdAndUpdate(id, { ...body, updatedBy: s.id }, { returnDocument: "after" }); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr") return fail("Forbidden", 403); const { id } = await params; await connectDB(); await CmsPage.findByIdAndDelete(id); return ok({ deleted: true }); } catch (e) { return handleApiError(e); } }