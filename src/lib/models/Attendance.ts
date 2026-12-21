import mongoose, { Schema, Document, Model } from "mongoose";

export type AttendanceStatus =
  | "present"
  | "absent"
  | "late"
  | "leave"
  | "half_day"
  | "pending"
  | "holiday"
  | "excused";

export interface IAttendance extends Document {
  batchId?: mongoose.Types.ObjectId;
  bootcampId?: mongoose.Types.ObjectId;
  campusId?: mongoose.Types.ObjectId;
  scannerStation?: string;
  sessionId?: mongoose.Types.ObjectId;
  confirmationRef?: string;
  policySnapshot?: Record<string, unknown>;
  studentId: mongoose.Types.ObjectId;
  date: Date;
  status: AttendanceStatus;
  checkInAt?: Date;
  checkOutAt?: Date;
  method?: "self" | "manual" | "qr";
  markedBy?: mongoose.Types.ObjectId;
  notes?: string;
  checkInGeo?: {
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    distanceMeters?: number;
    verified?: boolean;
    method?: string;
    issuedBy?: string;
    at?: Date;
  };
  checkOutGeo?: { latitude?: number; longitude?: number; accuracy?: number; distanceMeters?: number; verified?: boolean; at?: Date };
  workedMinutes?: number;
  createdAt: Date;
  updatedAt: Date;
}

const GeoPointSchema = new Schema(
  { latitude: Number, longitude: Number, accuracy: Number, distanceMeters: Number, verified: Boolean, method: String, issuedBy: String, at: Date },
  { _id: false }
);

const AttendanceSchema = new Schema<IAttendance>(
  {
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", index: true },
    bootcampId: { type: Schema.Types.ObjectId, ref: "Bootcamp", index: true },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus", index: true },
    scannerStation: { type: String, maxlength: 80 },
    sessionId: { type: Schema.Types.ObjectId, ref: "AttendanceSession", index: true },
    confirmationRef: { type: String, index: true },
    policySnapshot: Schema.Types.Mixed,
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["present", "absent", "late", "leave", "half_day", "pending", "holiday", "excused"],
      required: true,
      index: true,
    },
    checkInAt: Date,
    checkOutAt: Date,
    method: { type: String, enum: ["self", "manual", "qr"], default: "manual" },
    checkInGeo: GeoPointSchema,
    checkOutGeo: GeoPointSchema,
    workedMinutes: Number,
    markedBy: { type: Schema.Types.ObjectId, ref: "User" },
    notes: String,
  },
  { timestamps: true }
);

// One attendance record per user per attendance day.
AttendanceSchema.index({ studentId: 1, date: 1 }, { unique: true, name: "attendance_user_date_unique" });
AttendanceSchema.index({ batchId: 1, date: 1, status: 1 });
AttendanceSchema.index({ campusId: 1, date: 1, status: 1 });
AttendanceSchema.index({ date: 1, checkInAt: 1 });

export const Attendance: Model<IAttendance> = mongoose.models.Attendance || mongoose.model<IAttendance>("Attendance", AttendanceSchema);
