import mongoose, { Schema, Document, Model } from "mongoose";

/** One configurable daily attendance policy (singleton, key = "default"). */
export interface IAttendanceSettings extends Document {
  key: string;
  timezone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  /** Minimum minutes after check-in before check-out is allowed. */
  minWorkedMinutes: number;
  geofenceEnabled: boolean;
  /** When true, QR and self check-in/out are rejected outside the configured shift window. */
  enforceShiftWindow: boolean;
  /** When true, students may use the portal Check In / Check Out buttons as an alternative to QR. */
  manualAttendanceEnabled: boolean;
  campusId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const AttendanceSettingsSchema = new Schema<IAttendanceSettings>(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    timezone: { type: String, default: "Asia/Karachi" },
    shiftStart: { type: String, default: "17:00" },
    shiftEnd: { type: String, default: "23:00" },
    graceMinutes: { type: Number, default: 15 },
    minWorkedMinutes: { type: Number, default: 120, min: 0, max: 720 },
    geofenceEnabled: { type: Boolean, default: false },
    enforceShiftWindow: { type: Boolean, default: false },
    manualAttendanceEnabled: { type: Boolean, default: true },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus" },
  },
  { timestamps: true }
);
export const AttendanceSettings: Model<IAttendanceSettings> =
  mongoose.models.AttendanceSettings ||
  mongoose.model<IAttendanceSettings>("AttendanceSettings", AttendanceSettingsSchema);

export type CorrectionKind = "missing_check_in" | "missing_check_out" | "time_correction" | "status_change";

/** A request to fix missing or wrong attendance. HR approves or rejects it. */
export interface IAttendanceCorrection extends Document {
  userId: mongoose.Types.ObjectId;
  date: Date;
  kind: CorrectionKind;
  requestedStatus?: "present" | "absent" | "late" | "leave" | "half_day";
  requestedCheckInAt?: Date;
  requestedCheckOutAt?: Date;
  reason: string;
  supportingDocumentUrl?: string;
  originalRecord?: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: mongoose.Types.ObjectId;
  reviewNote?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const AttendanceCorrectionSchema = new Schema<IAttendanceCorrection>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true },
    kind: {
      type: String,
      enum: ["missing_check_in", "missing_check_out", "time_correction", "status_change"],
      default: "time_correction",
    },
    requestedStatus: { type: String, enum: ["present", "absent", "late", "leave", "half_day"] },
    requestedCheckInAt: Date,
    requestedCheckOutAt: Date,
    reason: { type: String, required: true },
    supportingDocumentUrl: String,
    originalRecord: Schema.Types.Mixed,
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewNote: String,
    reviewedAt: Date,
  },
  { timestamps: true }
);
export const AttendanceCorrection: Model<IAttendanceCorrection> =
  mongoose.models.AttendanceCorrection ||
  mongoose.model<IAttendanceCorrection>("AttendanceCorrection", AttendanceCorrectionSchema);
