import type { SessionUser } from "./session";
import { PERMISSION_CATALOG } from "@/lib/permissions-catalog";
import {
  ALL_PERMISSION_KEYS,
  allowedCustomPermissions,
  expandLegacyPermissions,
  isForbiddenForNonHr,
  profilePermissionsForRole,
} from "@/lib/role-permissions";

export { PERMISSION_CATALOG };

/**
 * Central permission service. Role profiles live in @/lib/role-permissions
 * and are auto-assigned on creation / role change / HR repair.
 * HR always passes. Staff/Mentor get their profile plus any custom extras HR
 * granted; Students get no admin keys (own-data access is role-based).
 * `attendance.qr.scan` and `users.*` are HR-only even if stored on a non-HR
 * account by an older version.
 */

export const ALL_PERMISSIONS = ALL_PERMISSION_KEYS;

export function expandPermissions(list: string[] | undefined | null): Set<string> {
  return expandLegacyPermissions(list);
}

export function hasPermission(user: SessionUser, perm: string): boolean {
  if (!user) return false;
  if (user.role === "hr") return true;
  if (isForbiddenForNonHr(perm)) return false;
  if (user.role === "student") return false;
  const explicit = expandPermissions(user.permissions);
  if (explicit.has(perm)) return true;
  // Legacy accounts created before explicit permissions existed inherit their
  // role profile until HR repairs/customises them. Accounts created by HR
  // always store the profile explicitly (permissionsCustomized = true).
  if (!user.permissionsCustomized && (user.permissions || []).length === 0) {
    return profilePermissionsForRole(user.role).includes(perm);
  }
  return false;
}

export function hasAnyPermission(user: SessionUser, perms: string[]): boolean {
  return perms.some((p) => hasPermission(user, p));
}

export function requirePermission(user: SessionUser, perm: string): void {
  if (!hasPermission(user, perm)) throw new Error("FORBIDDEN");
}

export function requireRole(user: SessionUser, roles: string[]): void {
  if (!roles.includes(user.role)) throw new Error("FORBIDDEN");
}

/** Automatic permission profile for a role (HR = all catalog keys). */
export function defaultPermissionsForRole(role: string): string[] {
  return profilePermissionsForRole(role);
}

/** Filter a requested list down to custom extras policy allows for the role. */
export function sanitizePermissions(role: string, perms: string[]): string[] {
  return allowedCustomPermissions(role, perms);
}
