import mongoose, { Schema, Document, Model } from "mongoose";
export interface IAttendance extends Document {
  batchId?: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  date: Date;
  status: "present" | "absent" | "late" | "excused";
  checkInAt?: Date;
  checkOutAt?: Date;
  method?: "self" | "manual" | "qr";
  markedBy?: mongoose.Types.ObjectId;
  notes?: string;
  checkInGeo?: { latitude?: number; longitude?: number; accuracy?: number; distanceMeters?: number; verified?: boolean; at?: Date };
  checkOutGeo?: { latitude?: number; longitude?: number; accuracy?: number; distanceMeters?: number; verified?: boolean; at?: Date };
  workedMinutes?: number;
  createdAt: Date;
  updatedAt: Date;
}
const GeoPointSchema = new Schema({
  latitude: Number, longitude: Number, accuracy: Number, distanceMeters: Number, verified: Boolean, at: Date,
}, { _id: false });
const AttendanceSchema = new Schema<IAttendance>({
  batchId: { type: Schema.Types.ObjectId, ref: "Batch", index: true },
  studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  date: { type: Date, required: true, index: true },
  status: { type: String, enum: ["present", "absent", "late", "excused"], required: true },
  checkInAt: Date,
  checkOutAt: Date,
      method: { type: String, enum: ["self", "manual", "qr"], default: "manual" },
  checkInGeo: GeoPointSchema,
  checkOutGeo: GeoPointSchema,
  workedMinutes: Number,
  markedBy: { type: Schema.Types.ObjectId, ref: "User" },
  notes: String,
}, { timestamps: true });
AttendanceSchema.index({ batchId: 1, studentId: 1, date: 1 }, { unique: true });
export const Attendance: Model<IAttendance> = mongoose.models.Attendance || mongoose.model<IAttendance>("Attendance", AttendanceSchema);
