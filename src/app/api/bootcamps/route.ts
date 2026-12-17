import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Bootcamp } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { bootcampSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { BOOTCAMP_SLUG, ensureCanonicalBootcamp } from "@/lib/bootcamp";
import { z } from "zod";

/** There is exactly one bootcamp: Blockchain 8.0. */
export async function GET() {
  try {
    const bootcamp = await ensureCanonicalBootcamp();
    return ok({ items: [bootcamp], item: bootcamp });
  } catch (e) {
    return handleApiError(e);
  }
}

/** Creating extra bootcamps is not allowed. */
export async function POST() {
  return fail("SMIT BOOTCAMP runs one program only: Blockchain 8.0. Edit the existing program instead.", 405);
}

const updateSchema = bootcampSchema.omit({ name: true, slug: true }).partial().extend({
  durationWeeks: z.number().int().min(1).max(104).optional(),
  tagline: z.string().max(120).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "bootcamps.manage")) return fail("Forbidden", 403);
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const bootcamp = await ensureCanonicalBootcamp();
    Object.assign(bootcamp, parsed.data, { updatedBy: s.id });
    await bootcamp.save();
    await audit(s, "bootcamp.updated", "Bootcamp", bootcamp._id.toString(), { slug: BOOTCAMP_SLUG, fields: Object.keys(parsed.data) });
    return ok({ item: bootcamp });
  } catch (e) {
    return handleApiError(e);
  }
}
