import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { InventoryItem } from "@/lib/models/InventoryOperations";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";

async function authorize() {
  const s = await getSession();
  if (!s) return { error: fail("Unauthenticated", 401) };
  if (s.role !== "hr" && !hasPermission(s, "inventory.manage")) return { error: fail("Forbidden", 403) };
  return { s };
}

const patchSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  serialNumber: z.string().trim().max(120).optional(),
  status: z.enum(["available", "allocated", "repair", "retired"]).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { error } = await authorize();
    if (error) return error;
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const item = await InventoryItem.findByIdAndUpdate(id, { $set: parsed.data }, { returnDocument: "after" });
    if (!item) return fail("Item not found", 404);
    return ok(item);
  } catch (e) {
    return handleApiError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { error } = await authorize();
    if (error) return error;
    const { id } = await params;
    await connectDB();
    const item = await InventoryItem.findByIdAndDelete(id);
    if (!item) return fail("Item not found", 404);
    return ok({ deleted: true });
  } catch (e) {
    return handleApiError(e);
  }
}
