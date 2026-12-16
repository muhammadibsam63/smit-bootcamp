import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Quiz } from "@/lib/models/Quizzes";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const { searchParams } = new URL(req.url); const batchId = searchParams.get("batchId"); const filter: any = {}; if (batchId) filter.batchId = batchId; const items = await Quiz.find(filter).sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && s.role !== "mentor") return fail("Forbidden", 403); await connectDB(); const body = await req.json(); const item = await Quiz.create({ ...body, createdBy: s.id }); return ok(item, 201); } catch (e) { return handleApiError(e); } }