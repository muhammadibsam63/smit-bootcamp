import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";

const schema = z.object({
  emailNotifications: z.boolean().optional(),
  attendanceReminders: z.boolean().optional(),
  assignmentReminders: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const user = await User.findById(s.id);
    if (!user) return fail("Not found", 404);
    user.preferences = { ...(user.preferences || {}), ...parsed.data } as any;
    await user.save();
    return ok({ preferences: user.preferences });
  } catch (e) { return handleApiError(e); }
}
