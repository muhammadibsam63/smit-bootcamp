import mongoose, { Schema, Document, Model } from "mongoose";

/** Permission catalogue stored in MongoDB (keys also live in src/lib/auth/permissions.ts). */
export interface IPermission extends Document {
  key: string;
  label: string;
  description?: string;
  group?: string;
  createdAt: Date;
}
const PermissionSchema = new Schema<IPermission>(
  {
    key: { type: String, required: true, unique: true, index: true },
    label: { type: String, required: true },
    description: String,
    group: String,
  },
  { timestamps: true }
);
export const Permission: Model<IPermission> =
  mongoose.models.Permission || mongoose.model<IPermission>("Permission", PermissionSchema);

/** Optional per-user explicit grants/denies (checked by the central permission service). */
export interface IRolePermission extends Document {
  role: "hr" | "staff" | "mentor" | "student";
  permission: string;
  allowed: boolean;
  createdAt: Date;
  updatedAt: Date;
}
const RolePermissionSchema = new Schema<IRolePermission>(
  {
    role: { type: String, enum: ["hr", "staff", "mentor", "student"], required: true, index: true },
    permission: { type: String, required: true, index: true },
    allowed: { type: Boolean, default: true },
  },
  { timestamps: true }
);
RolePermissionSchema.index({ role: 1, permission: 1 }, { unique: true });
export const RolePermission: Model<IRolePermission> =
  mongoose.models.RolePermission || mongoose.model<IRolePermission>("RolePermission", RolePermissionSchema);
