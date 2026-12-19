import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Event } from "@/lib/models/InventoryOperations";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "notifications.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    await connectDB();
    const item = await Event.findByIdAndDelete(id);
    if (!item) return fail("Event not found", 404);
    return ok({ deleted: true });
  } catch (e) {
    return handleApiError(e);
  }
}
