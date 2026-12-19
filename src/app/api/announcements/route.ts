import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Announcement } from "@/lib/models/Communication";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { announcementSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const audience = s.role === "hr" ? undefined : { $in: ["all", s.role === "student" ? "students" : s.role === "mentor" ? "mentors" : "staff"] }; const items = await Announcement.find((audience ? { audience } : {}) as any).sort({ createdAt: -1 }).limit(100); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "notifications.manage")) return fail("Forbidden", 403); const body = await req.json(); const parsed = announcementSchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const item = await Announcement.create({ ...parsed.data, createdBy: s.id, publishedAt: new Date() }); return ok(item, 201); } catch (e) { return handleApiError(e); } }