import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAuditLog extends Document {
  actorId?: mongoose.Types.ObjectId;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
  correlationId?: string;
  sourceModule?: string;
  /** Tamper-evident hash chain fields. */
  seq?: number;
  prevHash?: string;
  hash?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    actorRole: String,
    action: { type: String, required: true, index: true },
    targetType: { type: String, index: true },
    targetId: { type: String, index: true },
    metadata: Schema.Types.Mixed,
    ip: String,
    correlationId: { type: String, index: true },
    sourceModule: String,
    seq: { type: Number, index: true },
    prevHash: String,
    hash: String,
  },
  { timestamps: true }
);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
export const AuditLog: Model<IAuditLog> = mongoose.models.AuditLog || mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

export interface ISecurityEvent extends Document {
  type: string;
  userId?: mongoose.Types.ObjectId;
  email?: string;
  ip?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}
const SecurityEventSchema = new Schema<ISecurityEvent>(
  {
    type: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    email: { type: String, lowercase: true, trim: true, index: true },
    ip: String,
    metadata: Schema.Types.Mixed,
  },
  { timestamps: true }
);
SecurityEventSchema.index({ createdAt: -1 });
export const SecurityEvent: Model<ISecurityEvent> =
  mongoose.models.SecurityEvent || mongoose.model<ISecurityEvent>("SecurityEvent", SecurityEventSchema);
