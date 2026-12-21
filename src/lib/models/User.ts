import mongoose, { Schema, Document, Model } from "mongoose";

export type Role = "hr" | "staff" | "mentor" | "student";
export type UserStatus =
  | "pending_verification"
  | "verified"
  | "invited"
  | "active"
  | "suspended"
  | "deactivated";

export interface IUser extends Document {
  email: string;
  /** Empty until the user completes the invitation and sets their own password. */
  passwordHash?: string;
  name: string;
  role: Role;
  permissions: string[];
  permissionsCustomized?: boolean;
  status: UserStatus;
  emailVerified: boolean;
  emailVerifiedAt?: Date;
  bootcampId?: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  campusId?: mongoose.Types.ObjectId;
  profile: {
    phone?: string;
    avatarUrl?: string;
    avatarPublicId?: string;
    bio?: string;
    department?: string;
    designation?: string;
  };
  preferences: {
    emailNotifications: boolean;
    attendanceReminders: boolean;
    assignmentReminders: boolean;
    securityAlerts: boolean;
  };
  mfaSecret?: string;
  mfaEnabled: boolean;
  lastLoginAt?: Date;
  suspendedAt?: Date;
  deactivatedAt?: Date;
  deletedAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, default: "" },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ["hr", "staff", "mentor", "student"], required: true, index: true },
    permissions: { type: [String], default: [] },
    permissionsCustomized: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["pending_verification", "verified", "invited", "active", "suspended", "deactivated"],
      default: "pending_verification",
      index: true,
    },
    emailVerified: { type: Boolean, default: false, index: true },
    emailVerifiedAt: Date,
    bootcampId: { type: Schema.Types.ObjectId, ref: "Bootcamp", index: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", index: true },
    campusId: { type: Schema.Types.ObjectId, ref: "Campus", index: true },
    profile: { phone: String, avatarUrl: String, avatarPublicId: String, bio: String, department: String, designation: String },
    preferences: {
      emailNotifications: { type: Boolean, default: true },
      attendanceReminders: { type: Boolean, default: true },
      assignmentReminders: { type: Boolean, default: true },
      securityAlerts: { type: Boolean, default: true },
    },
    mfaSecret: String,
    mfaEnabled: { type: Boolean, default: false },
    lastLoginAt: Date,
    suspendedAt: Date,
    deactivatedAt: Date,
    deletedAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// One email may hold HR, Staff and Mentor accounts, but never two accounts with the same role.
UserSchema.index({ email: 1, role: 1 }, { unique: true, name: "user_email_role_unique" });
UserSchema.index({ role: 1, status: 1, name: 1 });

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
