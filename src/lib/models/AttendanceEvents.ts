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
    action: "check_in" | "check_out" | "complete";
    attendanceId?: mongoose.Types.ObjectId;
    status?: string;
    at: Date;
    station?: string;
    campusId?: mongoose.Types.ObjectId;
    confirmationRef?: string;
  };
  createdAt: Date;
}

const QRChallengeSchema = new Schema<IQRChallenge>(
  {
    challenge: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
    consumedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: Date,
    result: {
      action: { type: String, enum: ["check_in", "check_out", "complete"] },
      attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance" },
      status: String,
      at: Date,
      station: String,
      campusId: { type: Schema.Types.ObjectId, ref: "Campus" },
      confirmationRef: String,
    },
  },
  { timestamps: true }
);
// Expire documents shortly after validity ends (logs remain in audit).
QRChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 30 });
QRChallengeSchema.index({ userId: 1, createdAt: -1 });
export const QRChallenge: Model<IQRChallenge> =
  mongoose.models.QRChallenge || mongoose.model<IQRChallenge>("QRChallenge", QRChallengeSchema);

/**
 * Server-side attendance QR session shown on the HR screen.
 * A session holds one unpredictable, single-use random token. The token is
 * consumed atomically on a valid student scan, and a fresh session is created
 * for the same issuer right after the attendance write succeeds.
 */
export interface IAttendanceQrSession extends Document {
  token: string;
  issuedBy: mongoose.Types.ObjectId;
  status: "active" | "consumed" | "expired" | "replaced";
  expiresAt: Date;
  consumedAt?: Date;
  consumedBy?: mongoose.Types.ObjectId;
  replacedAt?: Date;
  result?: {
    action: "check_in" | "check_out";
    studentId?: mongoose.Types.ObjectId;
    attendanceId?: mongoose.Types.ObjectId;
    status?: string;
    at: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceQrSessionSchema = new Schema<IAttendanceQrSession>(
  {
    token: { type: String, required: true, unique: true, index: true },
    issuedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: ["active", "consumed", "expired", "replaced"], default: "active", index: true },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
    consumedBy: { type: Schema.Types.ObjectId, ref: "User" },
    replacedAt: Date,
    result: {
      action: { type: String, enum: ["check_in", "check_out"] },
      studentId: { type: Schema.Types.ObjectId, ref: "User" },
      attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance" },
      status: String,
      at: Date,
    },
  },
  { timestamps: true }
);
AttendanceQrSessionSchema.index({ issuedBy: 1, createdAt: -1 });
// Old sessions are removed after a week. Recent scan history comes from AttendanceEvent.
AttendanceQrSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });
export const AttendanceQrSession: Model<IAttendanceQrSession> =
  mongoose.models.AttendanceQrSession || mongoose.model<IAttendanceQrSession>("AttendanceQrSession", AttendanceQrSessionSchema);
