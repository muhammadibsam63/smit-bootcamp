import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { SupportTicket } from "@/lib/models/Communication";
import { getSession } from "@/lib/auth/session";
import { supportTicketSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const filter: any = {}; if (s.role === "student" || s.role === "mentor" || s.role === "staff") filter.userId = s.id; const items = await SupportTicket.find(filter).populate("userId", "name email role").sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); const body = await req.json(); const parsed = supportTicketSchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const item = await SupportTicket.create({ ...parsed.data, userId: s.id }); return ok(item, 201); } catch (e) { return handleApiError(e); } }