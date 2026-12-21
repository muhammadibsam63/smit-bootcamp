export type Portal = "student" | "staff";
export type Role = "hr" | "staff" | "mentor" | "student";

/** Roles allowed through each login portal. Server is the authority. */
export const PORTAL_ROLES: Record<Portal, Role[]> = {
  student: ["student"],
  staff: ["hr", "mentor", "staff"],
};

export function roleAllowedInPortal(role: string, portal: Portal): boolean {
  return (PORTAL_ROLES[portal] as string[]).includes(role);
}

export function portalMismatchMessage(portal: Portal): string {
  return portal === "student"
    ? "This is the Student Portal. HR, mentor and staff accounts must sign in through the Staff Portal."
    : "This is the Staff Portal. Student accounts must sign in through the Student Portal.";
}

export const ROLE_HOME: Record<Role, string> = {
  hr: "/hr",
  staff: "/staff",
  mentor: "/mentor",
  student: "/student",
};

/** Resolve which login tab to preselect. Staff is the default tab. */
export function resolvePortalTab(param: string | null | undefined, fallback: Portal = "staff"): Portal {
  return param === "student" || param === "staff" ? param : fallback;
}
