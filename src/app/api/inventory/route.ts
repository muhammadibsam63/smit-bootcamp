import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { InventoryItem } from "@/lib/models/InventoryOperations";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { inventorySchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const { searchParams } = new URL(req.url); const status = searchParams.get("status"); const filter: any = {}; if (status) filter.status = status; const items = await InventoryItem.find(filter).sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "inventory.manage")) return fail("Forbidden", 403); const body = await req.json(); const parsed = inventorySchema.safeParse(body); if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400); await connectDB(); const item = await InventoryItem.create(parsed.data); return ok(item, 201); } catch (e) { return handleApiError(e); } }