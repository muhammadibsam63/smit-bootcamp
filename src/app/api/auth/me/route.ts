import { getSession } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { ok, fail } from "@/lib/api";

export async function GET() {
  const s = await getSession();
  if (!s) return fail("Unauthenticated", 401);
  // Avatar lives on the user profile, not in the session payload. Look it up
  // best-effort so sidebar/header can show the real photo; a lookup failure
  // must never break authentication, so fall back to initials (null).
  let avatarUrl: string | null = null;
  try {
    await connectDB();
    const u = await User.findById(s.id).select("profile.avatarUrl").lean();
    avatarUrl = u?.profile?.avatarUrl || null;
  } catch { /* avatar is optional */ }
  return ok({ ...s, avatarUrl });
}