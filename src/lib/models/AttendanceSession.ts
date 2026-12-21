import mongoose, { Schema, Document, Model } from "mongoose";

/**
 * HR-controlled attendance session. HR displays a dynamic QR for the session;
 * Student / Mentor / Staff scan it from their own dashboards. Only the hash
 * of the current rotating token is stored — never the raw token.
 */
export interface IAttendanceSession extends Document {
  publicId: string;
  createdBy: mongoose.Types.ObjectId;
  campusId?: mongoose.Types.ObjectId;
  date: Date;
  status: "active" | "paused" | "ended";
  eligibleRoles: string[];
  eligibleBootcampIds: mongoose.Types.ObjectId[];
  eligibleBatchIds: mongoose.Types.ObjectId[];
  startsAt?: Date;
  endsAt?: Date;
  mode: string;
  tokenHash: string;
  tokenExpiresAt: Date;
  tokenVersion: number;
  pausedAt?: Date;
  endedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSessionSchema = new Schema<IAttendanceSession>(
  {
    publicId: { type: String, required: true, unique: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus", index: true },
    date: { type: Date, required: true, index: true },
    status: { type: String, enum: ["active", "paused", "ended"], default: "active", index: true },
    eligibleRoles: { type: [String], default: ["student", "mentor", "staff"] },
    eligibleBootcampIds: [{ type: Schema.Types.ObjectId, ref: "Bootcamp" }],
    eligibleBatchIds: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    startsAt: Date,
    endsAt: Date,
    mode: { type: String, default: "daily", maxlength: 40 },
    tokenHash: { type: String, required: true },
    tokenExpiresAt: { type: Date, required: true },
    tokenVersion: { type: Number, default: 1 },
    pausedAt: Date,
    endedAt: Date,
  },
  { timestamps: true }
);
AttendanceSessionSchema.index({ status: 1, date: -1 });
AttendanceSessionSchema.index({ createdBy: 1, status: 1, createdAt: -1 });

export const AttendanceSession: Model<IAttendanceSession> =
  mongoose.models.AttendanceSession ||
  mongoose.model<IAttendanceSession>("AttendanceSession", AttendanceSessionSchema);

/** Every accepted/rejected session scan, with idempotency request id. */
export interface IAttendanceScanLog extends Document {
  requestId: string;
  userId: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  action: "check_in" | "check_out" | "complete" | "rejected";
  attendanceId?: mongoose.Types.ObjectId;
  status?: string;
  reason?: string;
  confirmationRef?: string;
  at: Date;
  createdAt: Date;
}

const AttendanceScanLogSchema = new Schema<IAttendanceScanLog>(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "AttendanceSession", index: true },
    action: { type: String, enum: ["check_in", "check_out", "complete", "rejected"], required: true, index: true },
    attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance" },
    status: String,
    reason: String,
    confirmationRef: String,
    at: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);
AttendanceScanLogSchema.index({ at: -1 });

export const AttendanceScanLog: Model<IAttendanceScanLog> =
  mongoose.models.AttendanceScanLog ||
  mongoose.model<IAttendanceScanLog>("AttendanceScanLog", AttendanceScanLogSchema);
