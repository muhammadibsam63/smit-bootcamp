import mongoose, { Schema, Document, Model } from "mongoose";

/** Short-lived OTP challenge that proves ownership of an email address. */
export interface IEmailVerification extends Document {
  userId: mongoose.Types.ObjectId;
  email: string;
  role: "hr" | "staff" | "mentor" | "student";
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt?: Date;
  lastSentAt: Date;
  deliveryStatus: "pending" | "sent" | "failed";
  deliveryId?: string;
  deliveryError?: string;
  createdBy?: mongoose.Types.ObjectId;
  ip?: string;
  createdAt: Date;
  updatedAt: Date;
}

const EmailVerificationSchema = new Schema<IEmailVerification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    role: { type: String, enum: ["hr", "staff", "mentor", "student"], required: true },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true, index: true },
    consumedAt: Date,
    lastSentAt: { type: Date, default: Date.now },
    deliveryStatus: { type: String, enum: ["pending", "sent", "failed"], default: "pending" },
    deliveryId: String,
    deliveryError: String,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    ip: String,
  },
  { timestamps: true }
);
EmailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });
export const EmailVerification: Model<IEmailVerification> =
  mongoose.models.EmailVerification ||
  mongoose.model<IEmailVerification>("EmailVerification", EmailVerificationSchema);

/** Single-use account activation link issued after the OTP is verified. */
export interface IInvitation extends Document {
  userId: mongoose.Types.ObjectId;
  email: string;
  role: "hr" | "staff" | "mentor" | "student";
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  acceptedAt?: Date;
  invitedBy?: mongoose.Types.ObjectId;
  status: "pending" | "accepted" | "expired" | "revoked";
  deliveryStatus: "pending" | "sent" | "failed";
  deliveryId?: string;
  deliveryError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InvitationSchema = new Schema<IInvitation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    role: { type: String, enum: ["hr", "staff", "mentor", "student"], required: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: Date,
    acceptedAt: Date,
    invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
    status: { type: String, enum: ["pending", "accepted", "expired", "revoked"], default: "pending", index: true },
    deliveryStatus: { type: String, enum: ["pending", "sent", "failed"], default: "pending" },
    deliveryId: String,
    deliveryError: String,
  },
  { timestamps: true }
);
export const Invitation: Model<IInvitation> =
  mongoose.models.Invitation || mongoose.model<IInvitation>("Invitation", InvitationSchema);

/** Audit trail of every transactional email attempt (never stores OTPs or tokens). */
export interface IEmailDelivery extends Document {
  to: string;
  subject: string;
  kind: string;
  provider: string;
  status: "sent" | "failed";
  providerId?: string;
  error?: string;
  createdAt: Date;
}

const EmailDeliverySchema = new Schema<IEmailDelivery>(
  {
    to: { type: String, required: true, index: true },
    subject: { type: String, required: true },
    kind: { type: String, required: true, index: true },
    provider: { type: String, default: "resend" },
    status: { type: String, enum: ["sent", "failed"], required: true, index: true },
    providerId: String,
    error: String,
  },
  { timestamps: true }
);
export const EmailDelivery: Model<IEmailDelivery> =
  mongoose.models.EmailDelivery || mongoose.model<IEmailDelivery>("EmailDelivery", EmailDeliverySchema);
