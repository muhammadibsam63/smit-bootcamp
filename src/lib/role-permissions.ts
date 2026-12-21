import { PERMISSION_CATALOG } from "./permissions-catalog";

/**
 * Centralized role permission profiles — exactly four, one per account role.
 * Pure data/logic, safe to import in server and client components.
 *
 * Policy:
 * - HR profile = every catalog key. HR accounts store `permissions: []`
 *   because HR access is role-based (hasPermission short-circuits for HR);
 *   storing the full list would go stale when the catalog grows.
 * - Staff / Mentor profiles are applied automatically on creation, on role
 *   change, and by the HR-triggered repair. HR may add custom extras in Edit,
 *   but profile keys cannot be removed and forbidden keys can never be added.
 * - Student profile = no admin catalog keys. Students only reach their own
 *   data through role-based checks, so no custom admin keys are allowed either.
 * - Forbidden for every non-HR account: `attendance.qr.scan` (personal-QR
 *   scanning is HR-only) and every `users.*` key (account management is HR-only).
 */

export type AccountRole = "hr" | "staff" | "mentor" | "student";
export const ACCOUNT_ROLES: AccountRole[] = ["hr", "staff", "mentor", "student"];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);
const CATALOG_SET = new Set(ALL_PERMISSION_KEYS);

export const ROLE_PERMISSION_PROFILES: Record<AccountRole, string[]> = {
  hr: [...ALL_PERMISSION_KEYS],
  staff: [
    "attendance.read",
    "attendance.mark",
    "reports.view",
    "admissions.manage",
    "academic.manage",
    "notifications.manage",
  ],
  mentor: ["attendance.read", "assignments.manage", "grading.manage", "reports.view"],
  student: [],
};

export function isAccountRole(role: string): role is AccountRole {
  return (ACCOUNT_ROLES as string[]).includes(role);
}

/** Profile keys for a role (fresh copy; unknown roles get none). */
export function profilePermissionsForRole(role: string): string[] {
  return isAccountRole(role) ? [...ROLE_PERMISSION_PROFILES[role]] : [];
}

/** Keys no non-HR account may ever hold, however they were assigned. */
export function isForbiddenForNonHr(key: string): boolean {
  return key === "attendance.qr.scan" || key.startsWith("users.");
}

/**
 * Custom extras HR may add on top of a role profile. Students get none
 * (own-data access is role-based); HR needs none (full access by role).
 */
export function allowedCustomPermissions(role: string, requested: string[] | undefined | null): string[] {
  if (role !== "staff" && role !== "mentor") return [];
  return Array.from(new Set((requested || []).filter((p) => CATALOG_SET.has(p) && !isForbiddenForNonHr(p))));
}

/** Legacy keys from earlier versions, expanded to current catalog keys. */
const LEGACY_MAP: Record<string, string[]> = {
  "users.manage": ["users.read", "users.create", "users.update", "users.suspend", "users.delete"],
  "roles.manage": ["users.update"],
  // NOTE: attendance.qr.scan is deliberately absent — HR QR-session management is
  // HR-only and must never be granted via a legacy key either.
  "attendance.manage": ["attendance.read", "attendance.mark", "attendance.correct", "attendance.approve", "attendance.policy"],
  // "academic.manage" is a current catalog key (Staff profile), so it must not
  // legacy-expand into bootcamps.manage — bootcamp management stays HR/custom.
  "finance.manage": ["finance.manage"],
  "notifications.manage": ["notifications.manage"],
};

export function expandLegacyPermissions(list: string[] | undefined | null): Set<string> {
  const out = new Set<string>();
  (list || []).forEach((p) => {
    out.add(p);
    (LEGACY_MAP[p] || []).forEach((n) => out.add(n));
  });
  return out;
}

/**
 * Permissions to STORE for a newly created account. The role profile is
 * always applied server-side; frontend-supplied keys are only treated as
 * custom extras and are filtered through policy (never qr.scan / users.*).
 */
export function resolvePermissionsForCreate(role: string, requested?: string[] | null): string[] {
  if (role === "hr" || !isAccountRole(role)) return [];
  return Array.from(new Set([...ROLE_PERMISSION_PROFILES[role], ...allowedCustomPermissions(role, requested)]));
}

/**
 * Permissions to store after an edit. Profile keys are always (re-)applied.
 * If HR submitted an explicit permission list it defines the custom extras;
 * otherwise legitimate existing extras are preserved across a role change.
 * Forbidden keys are always stripped.
 */
export function resolvePermissionsForEdit(
  role: string,
  current: string[] | undefined | null,
  requested?: string[] | null
): string[] {
  if (role === "hr" || !isAccountRole(role)) return [];
  const extras =
    requested !== undefined && requested !== null
      ? allowedCustomPermissions(role, requested)
      : allowedCustomPermissions(role, Array.from(expandLegacyPermissions(current)));
  return Array.from(new Set([...ROLE_PERMISSION_PROFILES[role], ...extras]));
}

export interface PermissionRepair {
  permissions: string[];
  changed: boolean;
  added: string[];
  removed: string[];
}

/**
 * Idempotent repair for an existing account: fills in missing profile keys,
 * strips forbidden/unknown/legacy keys (legacy keys are first expanded so
 * legitimate access is kept in current form), preserves custom extras.
 * Never changes the role, so it can never grant HR.
 */
export function repairPermissions(role: string, current: string[] | undefined | null): PermissionRepair {
  const before = Array.from(new Set(current || []));
  const after = resolvePermissionsForEdit(role, before);
  const added = after.filter((p) => !before.includes(p));
  const removed = before.filter((p) => !after.includes(p));
  return { permissions: after, changed: added.length > 0 || removed.length > 0, added, removed };
}

/**
 * Self-service guard: nobody — HR included — may change their own role or
 * permissions. Returns an error message, or null when the edit is allowed.
 */
export function selfRoleOrPermissionChangeError(
  actorId: string,
  targetId: string,
  change: { roleChanged?: boolean; permissionsChanged?: boolean }
): string | null {
  if (actorId !== targetId) return null;
  if (change.roleChanged) return "You cannot change your own role. Ask another HR administrator.";
  if (change.permissionsChanged) return "You cannot change your own permissions. Ask another HR administrator.";
  return null;
}

/** Catalog labels for a role profile, for read-only UI summaries. */
export function profilePermissionLabels(role: string): string[] {
  const keys = new Set(profilePermissionsForRole(role));
  return PERMISSION_CATALOG.filter((p) => keys.has(p.key)).map((p) => p.label);
}
