import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employer } from "@/lib/models/InventoryOperations";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() { try { await connectDB(); const items = await Employer.find().sort({ name: 1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s || s.role !== "hr") return fail("Forbidden", 403); await connectDB(); const body = await req.json(); const item = await Employer.create(body); return ok(item, 201); } catch (e) { return handleApiError(e); } }