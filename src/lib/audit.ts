import { connectDB } from "@/lib/db";
import { AuditLog } from "@/lib/models/AuditLog";
import { SessionUser } from "@/lib/auth/session";
export async function audit(actor: SessionUser | null, action: string, targetType?: string, targetId?: string, metadata?: Record<string, unknown>, ip?: string) {
  await connectDB();
  await AuditLog.create({ actorId: actor?.id, action, targetType, targetId, metadata, ip });
}