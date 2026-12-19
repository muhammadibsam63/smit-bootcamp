import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Event } from "@/lib/models/InventoryOperations";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { eventSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { const s = await getSession(); await connectDB(); const audience = !s ? { $in: ["all", "students"] } : s.role === "hr" ? undefined : { $in: ["all", s.role === "student" ? "students" : s.role === "mentor" ? "mentors" : "staff"] }; const items = await Event.find((audience ? { audience } : {}) as any).sort({ startsAt: -1 }).limit(100); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "notifications.manage")) return fail("Forbidden", 403); const body = await req.json(); const parsed = eventSchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const data: any = { ...parsed.data, createdBy: s.id }; data.startsAt = new Date(data.startsAt); if (data.endsAt) data.endsAt = new Date(data.endsAt); const item = await Event.create(data); return ok(item, 201); } catch (e) { return handleApiError(e); } }