import { SessionUser } from "./session";
export const ALL_PERMISSIONS = ["users.manage","roles.manage","admissions.manage","academic.manage","attendance.manage","assignments.manage","grading.manage","certificates.manage","finance.manage","inventory.manage","cms.manage","reports.view","audit.view","notifications.manage"] as const;
export function hasPermission(user: SessionUser, perm: string): boolean { if (user.role === "hr") return true; return (user.permissions || []).includes(perm); }
export function requirePermission(user: SessionUser, perm: string) { if (!hasPermission(user, perm)) throw new Error("FORBIDDEN"); }
export function requireRole(user: SessionUser, roles: string[]) { if (!roles.includes(user.role)) throw new Error("FORBIDDEN"); }