import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { CmsPage } from "@/lib/models/CmsMedia";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { cmsPageSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { await connectDB(); const { searchParams } = new URL(req.url); const slug = searchParams.get("slug"); const filter: any = {}; if (slug) filter.slug = slug; const s = await getSession(); if (!s || s.role === "student") filter.status = "published"; const items = await CmsPage.find(filter).sort({ updatedAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "cms.manage")) return fail("Forbidden", 403); const body = await req.json(); const parsed = cmsPageSchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const item = await CmsPage.create({ ...parsed.data, updatedBy: s.id }); return ok(item, 201); } catch (e) { return handleApiError(e); } }