import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const { searchParams } = new URL(req.url); const batchId = searchParams.get("batchId"); const filter: any = {}; if (batchId) filter.batchId = batchId; if (s.role === "student") filter.studentId = s.id; const items = await Enrollment.find(filter).populate("studentId", "name email").sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403); await connectDB(); const body = await req.json(); const item = await Enrollment.create(body); return ok(item, 201); } catch (e) { return handleApiError(e); } }