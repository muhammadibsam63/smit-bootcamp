import { describe, expect, it } from "vitest";
import { PERMISSION_CATALOG } from "../permissions-catalog";
import {
  ACCOUNT_ROLES,
  ROLE_PERMISSION_PROFILES,
  isForbiddenForNonHr,
  profilePermissionsForRole,
  repairPermissions,
  resolvePermissionsForCreate,
  resolvePermissionsForEdit,
  selfRoleOrPermissionChangeError,
} from "../role-permissions";
import { hasPermission } from "../auth/permissions";
import { eligibleBatches } from "../batch-options";

describe("role permission profiles", () => {
  it("defines exactly the four account roles", () => {
    expect(Object.keys(ROLE_PERMISSION_PROFILES).sort()).toEqual([...ACCOUNT_ROLES].sort());
  });

  it("gives HR every catalog key", () => {
    expect(profilePermissionsForRole("hr").sort()).toEqual(PERMISSION_CATALOG.map((p) => p.key).sort());
  });

  it("gives Staff attendance/reports/academic keys but no HR-only keys", () => {
    const staff = profilePermissionsForRole("staff");
    expect(staff).toContain("attendance.read");
    expect(staff).toContain("attendance.mark");
    expect(staff).toContain("reports.view");
    for (const key of staff) {
      expect(isForbiddenForNonHr(key)).toBe(false);
      expect(key).not.toMatch(/^(finance|inventory|cms|audit|security|certificates)\./);
    }
  });

  it("gives Mentor exactly the teaching profile", () => {
    expect(profilePermissionsForRole("mentor").sort()).toEqual(
      ["assignments.manage", "attendance.read", "grading.manage", "reports.view"].sort()
    );
  });

  it("gives Student no admin catalog keys", () => {
    expect(profilePermissionsForRole("student")).toEqual([]);
  });

  it("only uses keys that exist in the catalog", () => {
    const catalog = new Set(PERMISSION_CATALOG.map((p) => p.key));
    for (const role of ACCOUNT_ROLES) {
      for (const key of ROLE_PERMISSION_PROFILES[role]) expect(catalog.has(key)).toBe(true);
    }
  });
});

describe("auto-assign on creation", () => {
  it("applies the profile when the frontend sends nothing", () => {
    expect(resolvePermissionsForCreate("mentor")).toEqual(profilePermissionsForRole("mentor"));
    expect(resolvePermissionsForCreate("staff", [])).toEqual(profilePermissionsForRole("staff"));
    expect(resolvePermissionsForCreate("student")).toEqual([]);
    expect(resolvePermissionsForCreate("hr")).toEqual([]); // HR access is role-based
  });

  it("merges allowed custom extras but strips qr.scan and users.* for non-HR", () => {
    const perms = resolvePermissionsForCreate("staff", [
      "reports.export",
      "attendance.qr.scan",
      "users.create",
      "users.read",
      "not.a.key",
    ]);
    expect(perms).toContain("reports.export");
    expect(perms).not.toContain("attendance.qr.scan");
    expect(perms.some((p) => p.startsWith("users."))).toBe(false);
    expect(perms).not.toContain("not.a.key");
    for (const key of profilePermissionsForRole("staff")) expect(perms).toContain(key);
  });

  it("never grants admin keys to students, even if requested", () => {
    expect(resolvePermissionsForCreate("student", ["attendance.read", "reports.view"])).toEqual([]);
  });
});

describe("role change / edit", () => {
  it("re-applies the new profile, preserves legit extras, strips forbidden", () => {
    const perms = resolvePermissionsForEdit("mentor", [
      "attendance.read", "attendance.mark", "reports.export", "attendance.qr.scan", "users.update",
    ]);
    for (const key of profilePermissionsForRole("mentor")) expect(perms).toContain(key);
    expect(perms).toContain("reports.export"); // custom extra preserved
    expect(perms).not.toContain("attendance.qr.scan");
    expect(perms).not.toContain("users.update");
  });

  it("explicit edit list defines extras but cannot remove profile keys", () => {
    const perms = resolvePermissionsForEdit("staff", profilePermissionsForRole("staff"), ["reports.export"]);
    for (const key of profilePermissionsForRole("staff")) expect(perms).toContain(key);
    expect(perms).toContain("reports.export");
  });

  it("moving to student or HR clears stored admin keys", () => {
    expect(resolvePermissionsForEdit("student", ["attendance.read"])).toEqual([]);
    expect(resolvePermissionsForEdit("hr", ["attendance.read"])).toEqual([]);
  });
});

describe("existing-user repair", () => {
  it("fills missing profile keys and strips forbidden keys", () => {
    const r = repairPermissions("mentor", ["attendance.qr.scan", "users.read", "reports.export"]);
    expect(r.changed).toBe(true);
    for (const key of profilePermissionsForRole("mentor")) expect(r.permissions).toContain(key);
    expect(r.permissions).toContain("reports.export");
    expect(r.removed).toEqual(expect.arrayContaining(["attendance.qr.scan", "users.read"]));
  });

  it("is idempotent", () => {
    const once = repairPermissions("staff", []);
    const twice = repairPermissions("staff", once.permissions);
    expect(twice.changed).toBe(false);
    expect(twice.permissions).toEqual(once.permissions);
    expect(repairPermissions("student", []).changed).toBe(false);
    expect(repairPermissions("hr", []).changed).toBe(false);
  });

  it("expands legacy keys into current form instead of dropping access", () => {
    const r = repairPermissions("staff", ["attendance.manage"]);
    expect(r.permissions).toContain("attendance.correct");
    expect(r.permissions).not.toContain("attendance.manage");
    expect(r.permissions).not.toContain("attendance.qr.scan");
  });

  it("does not let the staff profile legacy-expand into bootcamps.manage", () => {
    const r = repairPermissions("staff", profilePermissionsForRole("staff"));
    expect(r.changed).toBe(false);
    expect(r.permissions).not.toContain("bootcamps.manage");
  });
});

describe("self role/permission guard", () => {
  it("blocks changing your own role or permissions", () => {
    expect(selfRoleOrPermissionChangeError("u1", "u1", { roleChanged: true })).toMatch(/own role/);
    expect(selfRoleOrPermissionChangeError("u1", "u1", { permissionsChanged: true })).toMatch(/own permissions/);
  });

  it("allows editing yourself otherwise and editing others", () => {
    expect(selfRoleOrPermissionChangeError("u1", "u1", {})).toBeNull();
    expect(selfRoleOrPermissionChangeError("hr1", "u2", { roleChanged: true, permissionsChanged: true })).toBeNull();
  });
});

describe("hasPermission enforcement", () => {
  const base = { id: "1", email: "x@example.com", name: "X" };
  it("denies qr.scan and users.* to non-HR even if stored", () => {
    const staff = { ...base, role: "staff" as const, permissions: ["attendance.qr.scan", "users.read", "users.manage"], permissionsCustomized: true };
    expect(hasPermission(staff, "attendance.qr.scan")).toBe(false);
    expect(hasPermission(staff, "users.read")).toBe(false);
  });

  it("denies admin keys to students even if stored", () => {
    const student = { ...base, role: "student" as const, permissions: ["attendance.read"], permissionsCustomized: true };
    expect(hasPermission(student, "attendance.read")).toBe(false);
  });

  it("legacy uncustomised accounts inherit their role profile", () => {
    const mentor = { ...base, role: "mentor" as const, permissions: [] };
    expect(hasPermission(mentor, "grading.manage")).toBe(true);
    expect(hasPermission(mentor, "attendance.mark")).toBe(false);
  });
});

describe("strict batch filtering for the New User form", () => {
  const batches = [
    { _id: "b1", name: "Morning", status: "active", bootcampId: "bc1", campusId: "c1" },
    { _id: "b2", name: "Evening", status: "active", bootcampId: "bc1", campusId: "c2" },
    { _id: "b3", name: "Other", status: "planned", bootcampId: "bc2", campusId: "c1" },
    { _id: "b4", name: "Old", status: "archived", bootcampId: "bc1", campusId: "c1" },
  ];
  it("matches bootcamp AND campus only, no fallback", () => {
    expect(eligibleBatches(batches, "bc1", "c1", { strict: true }).options.map((b) => b._id)).toEqual(["b1"]);
    expect(eligibleBatches(batches, "bc9", "c1", { strict: true }).options).toEqual([]);
    expect(eligibleBatches(batches, "bc1", "", { strict: true }).options.map((b) => b._id)).toEqual(["b1", "b2"]);
  });
});
