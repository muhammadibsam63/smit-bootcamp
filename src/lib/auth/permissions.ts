import type { SessionUser } from "./session";
import { PERMISSION_CATALOG } from "@/lib/permissions-catalog";

export { PERMISSION_CATALOG };

/**
 * Central permission service. Deny-by-default for every non-HR account.
 * HR always passes. Staff, Mentor and Student only get what HR explicitly assigned.
 */

/** Legacy permission keys from earlier versions mapped to the new explicit keys. */
const LEGACY_MAP: Record<string, string[]> = {
  "users.manage": ["users.read", "users.create", "users.update", "users.suspend", "users.delete"],
  "roles.manage": ["users.update"],
  // NOTE: attendance.qr.scan is deliberately absent — personal-QR scanning is HR-only
  // and must never be granted to Staff/Mentor/Student, legacy keys included.
  "attendance.manage": ["attendance.read", "attendance.mark", "attendance.correct", "attendance.approve", "attendance.policy"],
  "academic.manage": ["bootcamps.manage", "academic.manage"],
  "finance.manage": ["finance.manage"],
  "notifications.manage": ["notifications.manage"],
};

export const ALL_PERMISSIONS = PERMISSION_CATALOG.map((p) => p.key);

export function expandPermissions(list: string[] | undefined | null): Set<string> {
  const out = new Set<string>();
  (list || []).forEach((p) => {
    out.add(p);
    (LEGACY_MAP[p] || []).forEach((n) => out.add(n));
  });
  return out;
}

export function hasPermission(user: SessionUser, perm: string): boolean {
  if (!user) return false;
  if (user.role === "hr") return true;
  // Personal-QR scanning is HR-only: even an explicitly stored
  // attendance.qr.scan on a non-HR account grants nothing.
  if (perm === "attendance.qr.scan") return false;
  const explicit = expandPermissions(user.permissions);
  if (explicit.has(perm)) return true;
  // Legacy accounts created before explicit permissions existed inherit role defaults
  // until HR customises them. Accounts created by HR always have permissionsCustomized = true.
  if (!user.permissionsCustomized && (user.permissions || []).length === 0) {
    return defaultPermissionsForRole(user.role).includes(perm);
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

/** Permissions that make sense for a role in the admin UI. */
export function defaultPermissionsForRole(role: string): string[] {
  if (role === "mentor") return ["attendance.read", "attendance.mark", "grading.manage", "assignments.manage"];
  if (role === "staff") return ["admissions.manage", "academic.manage", "attendance.read", "attendance.mark", "users.read", "reports.view", "notifications.manage"];
  return [];
}

export function sanitizePermissions(role: string, perms: string[]): string[] {
  if (role === "hr") return [];
  const valid = new Set(ALL_PERMISSIONS);
  // attendance.qr.scan is HR-only and is never stored on non-HR accounts.
  return Array.from(new Set(perms.filter((p) => valid.has(p) && p !== "attendance.qr.scan")));
}
