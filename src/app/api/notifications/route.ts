import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Notification } from "@/lib/models/Communication";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const items = await Notification.find({ userId: s.id }).sort({ createdAt: -1 }).limit(50); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const body = await req.json(); if (body.markAllRead) { await Notification.updateMany({ userId: s.id, read: false }, { read: true }); return ok({ updated: true }); } if (body.id) { await Notification.findByIdAndUpdate(body.id, { read: true }); return ok({ updated: true }); } if (s.role !== "hr" && s.role !== "staff") return fail("Forbidden", 403); const item = await Notification.create(body); return ok(item, 201); } catch (e) { return handleApiError(e); } }