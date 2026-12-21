import mongoose, { Schema, Document, Model } from "mongoose";
import type {
  PolicyScopeType,
  EarlyCheckoutRule,
  MissingCheckoutPolicy,
  NonWorkingDayHandling,
} from "@/lib/attendance-policy-engine";

/**
 * Enterprise attendance collections. All additive / backward compatible:
 * existing Attendance, AttendanceSettings (org default), AttendanceSession,
 * AttendanceScanLog and AttendanceCorrection records are untouched.
 */

/* ---------------- Scoped policy documents ---------------- */

export interface IAttendancePolicyDoc extends Document {
  name: string;
  scopeType: PolicyScopeType;
  /** Role name for scope "role"; ObjectId string for user/batch/bootcamp/campus; undefined for org. */
  scopeId?: string;
  active: boolean;
  // Policy fields — all optional; undefined means "inherit from lower scope".
  shiftStart?: string;
  shiftEnd?: string;
  checkInOpensMinutesBefore?: number;
  graceMinutes?: number;
  lateThresholdMinutes?: number;
  minDurationMinutes?: number;
  earliestCheckout?: string | null;
  earlyCheckoutRule?: EarlyCheckoutRule;
  maxDurationMinutes?: number | null;
  checkoutDeadline?: string | null;
  missingCheckoutPolicy?: MissingCheckoutPolicy;
  multipleSessions?: boolean;
  overtimeEnabled?: boolean;
  overtimeThresholdMinutes?: number | null;
  holidayHandling?: NonWorkingDayHandling;
  weeklyOffHandling?: NonWorkingDayHandling;
  weeklyOffDays?: number[];
  timezone?: string;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const hhmm = { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ };

const AttendancePolicyDocSchema = new Schema<IAttendancePolicyDoc>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    scopeType: {
      type: String,
      enum: ["org", "campus", "bootcamp", "batch", "role", "user"],
      required: true,
      index: true,
    },
    scopeId: { type: String, trim: true, index: true },
    active: { type: Boolean, default: true, index: true },
    shiftStart: hhmm,
    shiftEnd: hhmm,
    checkInOpensMinutesBefore: { type: Number, min: 0, max: 720 },
    graceMinutes: { type: Number, min: 0, max: 720 },
    lateThresholdMinutes: { type: Number, min: 0, max: 720 },
    minDurationMinutes: { type: Number, min: 0, max: 1440 },
    earliestCheckout: { ...hhmm, default: undefined },
    earlyCheckoutRule: { type: String, enum: ["allow", "flag", "reject"] },
    maxDurationMinutes: { type: Number, min: 0, max: 2880 },
    checkoutDeadline: { ...hhmm, default: undefined },
    missingCheckoutPolicy: { type: String, enum: ["flag", "absent", "pending_review", "auto_checkout"] },
    multipleSessions: Boolean,
    overtimeEnabled: Boolean,
    overtimeThresholdMinutes: { type: Number, min: 0, max: 2880 },
    holidayHandling: { type: String, enum: ["skip", "require", "optional"] },
    weeklyOffHandling: { type: String, enum: ["skip", "require", "optional"] },
    weeklyOffDays: { type: [Number], default: undefined },
    timezone: { type: String, maxlength: 64 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
AttendancePolicyDocSchema.index({ scopeType: 1, scopeId: 1, active: 1, updatedAt: -1 });

export const AttendancePolicyDoc: Model<IAttendancePolicyDoc> =
  mongoose.models.AttendancePolicyDoc ||
  mongoose.model<IAttendancePolicyDoc>("AttendancePolicyDoc", AttendancePolicyDocSchema);

/* ---------------- Holidays / weekly offs / closures ---------------- */

export type HolidayType = "holiday" | "weekly_off" | "special" | "closure";

export interface IAttendanceHoliday extends Document {
  /** Attendance-day key: UTC midnight of the calendar date (same convention as Attendance.date). */
  date: Date;
  name: string;
  type: HolidayType;
  campusId?: mongoose.Types.ObjectId;
  bootcampId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceHolidaySchema = new Schema<IAttendanceHoliday>(
  {
    date: { type: Date, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    type: { type: String, enum: ["holiday", "weekly_off", "special", "closure"], default: "holiday", index: true },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus", index: true },
    bootcampId: { type: Schema.Types.ObjectId, ref: "Bootcamp", index: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
AttendanceHolidaySchema.index({ date: 1, campusId: 1, batchId: 1 });

export const AttendanceHoliday: Model<IAttendanceHoliday> =
  mongoose.models.AttendanceHoliday ||
  mongoose.model<IAttendanceHoliday>("AttendanceHoliday", AttendanceHolidaySchema);

/* ---------------- Leave ---------------- */

export type LeaveStatus = "approved" | "pending" | "rejected";

export interface IAttendanceLeave extends Document {
  userId: mongoose.Types.ObjectId;
  /** Inclusive attendance-day keys (UTC midnight). */
  fromDate: Date;
  toDate: Date;
  category: string;
  status: LeaveStatus;
  reason?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceLeaveSchema = new Schema<IAttendanceLeave>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    fromDate: { type: Date, required: true, index: true },
    toDate: { type: Date, required: true, index: true },
    category: { type: String, default: "general", trim: true, maxlength: 60 },
    status: { type: String, enum: ["approved", "pending", "rejected"], default: "pending", index: true },
    reason: { type: String, maxlength: 1000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    reviewNote: { type: String, maxlength: 1000 },
  },
  { timestamps: true }
);
AttendanceLeaveSchema.index({ userId: 1, fromDate: 1, toDate: 1, status: 1 });

export const AttendanceLeave: Model<IAttendanceLeave> =
  mongoose.models.AttendanceLeave ||
  mongoose.model<IAttendanceLeave>("AttendanceLeave", AttendanceLeaveSchema);

/* ---------------- Scanner / display devices ---------------- */

export interface IScannerDevice extends Document {
  name: string;
  campusId?: mongoose.Types.ObjectId;
  kind: "display" | "scanner";
  status: "active" | "revoked" | "disabled";
  lastActivityAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  revokedBy?: mongoose.Types.ObjectId;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ScannerDeviceSchema = new Schema<IScannerDevice>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus", index: true },
    kind: { type: String, enum: ["display", "scanner"], default: "display", index: true },
    status: { type: String, enum: ["active", "revoked", "disabled"], default: "active", index: true },
    lastActivityAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: Date,
  },
  { timestamps: true }
);
ScannerDeviceSchema.index({ campusId: 1, status: 1, lastActivityAt: -1 });

export const ScannerDevice: Model<IScannerDevice> =
  mongoose.models.ScannerDevice ||
  mongoose.model<IScannerDevice>("ScannerDevice", ScannerDeviceSchema);

/* ---------------- Exceptions (HR review queue) ---------------- */

export type ExceptionStatus = "open" | "reviewing" | "resolved" | "rejected" | "clarification";

export interface IAttendanceException extends Document {
  userId: mongoose.Types.ObjectId;
  date: Date;
  kind: string;
  status: ExceptionStatus;
  detail?: string;
  attendanceId?: mongoose.Types.ObjectId;
  notes: { by?: mongoose.Types.ObjectId; note: string; at: Date }[];
  history: { action: string; by?: mongoose.Types.ObjectId; detail?: string; at: Date }[];
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceExceptionSchema = new Schema<IAttendanceException>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true },
    kind: { type: String, required: true, trim: true, maxlength: 60, index: true },
    status: {
      type: String,
      enum: ["open", "reviewing", "resolved", "rejected", "clarification"],
      default: "open",
      index: true,
    },
    detail: { type: String, maxlength: 2000 },
    attendanceId: { type: Schema.Types.ObjectId, ref: "Attendance" },
    notes: [
      {
        by: { type: Schema.Types.ObjectId, ref: "User" },
        note: { type: String, required: true, maxlength: 2000 },
        at: { type: Date, default: Date.now },
      },
    ],
    history: [
      {
        action: { type: String, required: true, maxlength: 80 },
        by: { type: Schema.Types.ObjectId, ref: "User" },
        detail: { type: String, maxlength: 1000 },
        at: { type: Date, default: Date.now },
      },
    ],
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
AttendanceExceptionSchema.index({ status: 1, date: -1 });
AttendanceExceptionSchema.index({ userId: 1, date: 1, status: 1 });

export const AttendanceException: Model<IAttendanceException> =
  mongoose.models.AttendanceException ||
  mongoose.model<IAttendanceException>("AttendanceException", AttendanceExceptionSchema);
