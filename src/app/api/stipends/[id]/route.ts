import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Stipend } from "@/lib/models/ProjectsCertificates";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";

const patchSchema = z.object({
  status: z.enum(["pending", "approved", "paid", "rejected"]).optional(),
  amount: z.number().nonnegative().optional(),
  period: z.string().trim().max(40).optional(),
  paidAt: z.string().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "finance.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const set: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.status === "paid" && !parsed.data.paidAt) set.paidAt = new Date();
    if (parsed.data.paidAt) set.paidAt = new Date(parsed.data.paidAt);
    await connectDB();
    const item = await Stipend.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" })
      .populate("studentId", "name email")
      .populate("batchId", "name code");
    if (!item) return fail("Stipend not found", 404);
    return ok(item);
  } catch (e) {
    return handleApiError(e);
  }
}
