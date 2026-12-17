import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuditLog } from "@/lib/models/AuditLog";
import type { SessionUser } from "@/lib/auth/session";

export interface AuditOptions {
  correlationId?: string;
  sourceModule?: string;
}

/**
 * Append-only, hash-chained audit log.
 * Each entry stores the previous hash and its own SHA-256 hash over the entry content,
 * so any change or deletion breaks the chain and can be detected.
 * Never pass passwords, OTPs, session tokens or raw QR payloads in metadata.
 */
export async function audit(
  actor: SessionUser | null,
  action: string,
  targetType?: string,
  targetId?: string,
  metadata?: Record<string, unknown>,
  ip?: string,
  opts?: AuditOptions
) {
  await connectDB();
  try {
    const prev = await AuditLog.findOne({ hash: { $exists: true } }).sort({ seq: -1 }).select("seq hash").lean();
    const seq = ((prev as any)?.seq || 0) + 1;
    const prevHash = (prev as any)?.hash || "GENESIS";
    const createdAt = new Date();
    const body = {
      actorId: actor?.id || "system",
      actorRole: actor?.role || "system",
      action,
      targetType: targetType || "",
      targetId: targetId || "",
      metadata: metadata || {},
      createdAt: createdAt.toISOString(),
      seq,
      prevHash,
    };
    const hash = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
    await AuditLog.create({
      actorId: actor?.id,
      actorRole: actor?.role,
      action,
      targetType,
      targetId,
      metadata,
      ip,
      correlationId: opts?.correlationId,
      sourceModule: opts?.sourceModule,
      seq,
      prevHash,
      hash,
      createdAt,
    });
  } catch (e) {
    // Fall back to an un-chained row rather than losing the event entirely.
    console.error("audit chain error", e);
    try {
      await AuditLog.create({ actorId: actor?.id, actorRole: actor?.role, action, targetType, targetId, metadata, ip });
    } catch (e2) {
      console.error("audit failed", e2);
    }
  }
}

export function newCorrelationId() {
  return crypto.randomUUID();
}

/** Verifies the hash chain without modifying anything. Returns the first broken entry if any. */
export async function verifyAuditChain(limit = 2000) {
  await connectDB();
  const rows = await AuditLog.find({ hash: { $exists: true } }).sort({ seq: 1 }).limit(limit).lean();
  let prevHash = "GENESIS";
  for (const row of rows as any[]) {
    const body = {
      actorId: row.actorId ? String(row.actorId) : "system",
      actorRole: row.actorRole || "system",
      action: row.action,
      targetType: row.targetType || "",
      targetId: row.targetId || "",
      metadata: row.metadata || {},
      createdAt: new Date(row.createdAt).toISOString(),
      seq: row.seq,
      prevHash: row.prevHash,
    };
    const expected = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
    if (row.prevHash !== prevHash || row.hash !== expected) {
      return { valid: false, brokenAt: row._id, seq: row.seq, checked: rows.length };
    }
    prevHash = row.hash;
  }
  return { valid: true, checked: rows.length };
}
