import { connectDB } from "@/lib/db";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { const s = await getSession(); if (!s || s.role !== "hr") return fail("Forbidden", 403); await connectDB(); const items = await SecurityEvent.find().sort({ createdAt: -1 }).limit(200); return ok({ items }); } catch (e) { return handleApiError(e); } }