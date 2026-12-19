import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Submission } from "@/lib/models/Assignments";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const { id } = await params; await connectDB(); const item = await Submission.findById(id); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role === "student") return fail("Forbidden", 403); const { id } = await params; await connectDB(); const body = await req.json(); const item = await Submission.findByIdAndUpdate(id, { ...body, gradedBy: s.id, status: "graded" }, { returnDocument: "after" }); if (!item) return fail("Not found", 404); return ok(item); } catch (e) { return handleApiError(e); } }