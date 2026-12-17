import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Bootcamp } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { BOOTCAMP_SLUG } from "@/lib/bootcamp";
import { bootcampSchema } from "@/lib/validation";
import { z } from "zod";

const updateSchema = bootcampSchema.omit({ name: true, slug: true }).partial().extend({
  durationWeeks: z.number().int().min(1).max(104).optional(),
  tagline: z.string().max(120).optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await connectDB();
    const item = await Bootcamp.findOne({
      $or: [{ _id: id.match(/^[a-f0-9]{24}$/i) ? id : undefined }, { slug: BOOTCAMP_SLUG }],
    });
    if (!item) return fail("Not found", 404);
    return ok({ item, items: [item] });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "bootcamps.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const item = await Bootcamp.findOne({ _id: id.match(/^[a-f0-9]{24}$/i) ? id : undefined, slug: BOOTCAMP_SLUG });
    if (!item) return fail("Only Blockchain 8.0 can be managed on this platform.", 404);
    Object.assign(item, parsed.data, { updatedBy: s.id });
    await item.save();
    await audit(s, "bootcamp.updated", "Bootcamp", item._id.toString(), { fields: Object.keys(parsed.data) });
    return ok({ item });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function DELETE() {
  return fail("Blockchain 8.0 is the single program and cannot be deleted.", 405);
}
