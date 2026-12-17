import mongoose, { Schema, Document, Model } from "mongoose";

/** Append-only attendance history. The current summary lives in Attendance. */
export interface IAttendanceEvent extends Document {
  userId: mongoose.Types.ObjectId;
  attendanceId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  date: Date;
  type: "check_in" | "check_out" | "manual_mark" | "correction" | "qr_scan";
  source: "self" | "qr" | "manual_hr" | "correction";
  previous?: Record<string, unknown> | null;
  next?: Record<string, unknown> | null;
  reason?: string;
  actorId?: mongoose.Types.ObjectId;
  correlationId?: string;
  createdAt: Date;
}

const AttendanceEventSchema = new Schema<IAttendanceEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance", index: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", index: true },
    date: { type: Date, required: true, index: true },
    type: {
      type: String,
      enum: ["check_in", "check_out", "manual_mark", "correction", "qr_scan"],
      required: true,
      index: true,
    },
    source: { type: String, enum: ["self", "qr", "manual_hr", "correction"], required: true },
    previous: Schema.Types.Mixed,
    next: Schema.Types.Mixed,
    reason: String,
    actorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    correlationId: { type: String, index: true },
  },
  { timestamps: true }
);
AttendanceEventSchema.index({ userId: 1, date: -1 });
export const AttendanceEvent: Model<IAttendanceEvent> =
  mongoose.models.AttendanceEvent || mongoose.model<IAttendanceEvent>("AttendanceEvent", AttendanceEventSchema);

/**
 * One-time dynamic QR challenge shown by a user and scanned by HR.
 * Only a random public id (challenge) and an HMAC signature travel inside the QR.
 * The record is consumed atomically so two scanners can never both succeed.
 */
export interface IQRChallenge extends Document {
  challenge: string;
  userId: mongoose.Types.ObjectId;
  expiresAt: Date;
  consumedAt?: Date;
  consumedBy?: mongoose.Types.ObjectId;
  revokedAt?: Date;
  result?: {
    action: "check_in" | "check_out";
    attendanceId?: mongoose.Types.ObjectId;
    status?: string;
    at: Date;
  };
  createdAt: Date;
}

const QRChallengeSchema = new Schema<IQRChallenge>(
  {
    challenge: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    consumedAt: Date,
    consumedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: Date,
    result: {
      action: { type: String, enum: ["check_in", "check_out"] },
      attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance" },
      status: String,
      at: Date,
    },
  },
  { timestamps: true }
);
// Expire documents shortly after validity ends (logs remain in audit).
QRChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 30 });
QRChallengeSchema.index({ userId: 1, createdAt: -1 });
export const QRChallenge: Model<IQRChallenge> =
  mongoose.models.QRChallenge || mongoose.model<IQRChallenge>("QRChallenge", QRChallengeSchema);
