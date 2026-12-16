import { getSession } from "@/lib/auth/session";
import { ok, fail } from "@/lib/api";
export async function GET() { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); return ok(s); }