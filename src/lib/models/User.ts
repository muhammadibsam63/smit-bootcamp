import mongoose, { Schema, Document, Model } from "mongoose";
export type Role = "hr" | "staff" | "mentor" | "student";
export interface IUser extends Document {
  email: string; passwordHash: string; name: string; role: Role; permissions: string[];
  status: "active" | "suspended" | "invited";
  profile: { phone?: string; avatarUrl?: string; bio?: string; department?: string; designation?: string; };
  preferences: { emailNotifications: boolean; attendanceReminders: boolean; assignmentReminders: boolean; securityAlerts: boolean };
  mfaSecret?: string; mfaEnabled: boolean; lastLoginAt?: Date; createdAt: Date; updatedAt: Date;
}
const UserSchema = new Schema<IUser>({
  // Not unique: HR, Mentor and Staff can share one email and sign in with their own password.
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, enum: ["hr","staff","mentor","student"], required: true, index: true },
  permissions: { type: [String], default: [] },
  status: { type: String, enum: ["active","suspended","invited"], default: "active", index: true },
  profile: { phone: String, avatarUrl: String, bio: String, department: String, designation: String },
  preferences: {
    emailNotifications: { type: Boolean, default: true },
    attendanceReminders: { type: Boolean, default: true },
    assignmentReminders: { type: Boolean, default: true },
    securityAlerts: { type: Boolean, default: true },
  },
  mfaSecret: String,
  mfaEnabled: { type: Boolean, default: false },
  lastLoginAt: Date,
}, { timestamps: true });
export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);