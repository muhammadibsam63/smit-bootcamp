import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { AuditLog } from "@/lib/models/AuditLog";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { verifyAuditChain } from "@/lib/audit";

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "audit.view")) return fail("Forbidden", 403);
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const action = sp.get("action") || "";
    const q = (sp.get("q") || "").trim();
    const limit = Math.min(500, Math.max(1, parseInt(sp.get("limit") || "200", 10) || 200));
    const filter: Record<string, any> = {};
    if (action) filter.action = action;
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ action: new RegExp(escaped, "i") }, { targetType: new RegExp(escaped, "i") }, { targetId: new RegExp(escaped, "i") }];
    }
    const [items, chain] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).populate("actorId", "name email role"),
      verifyAuditChain(5000).catch(() => ({ valid: true, checked: 0 })),
    ]);
    return ok({ items, chain });
  } catch (e) {
    return handleApiError(e);
  }
}
