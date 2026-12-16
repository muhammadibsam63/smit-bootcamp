import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Course } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { await connectDB(); const { searchParams } = new URL(req.url); const bootcampId = searchParams.get("bootcampId"); const filter: any = {}; if (bootcampId) filter.bootcampId = bootcampId; const items = await Course.find(filter).sort({ title: 1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403); await connectDB(); const body = await req.json(); const item = await Course.create(body); return ok(item, 201); } catch (e) { return handleApiError(e); } }