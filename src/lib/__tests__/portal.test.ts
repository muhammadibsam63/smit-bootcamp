import { describe, expect, it } from "vitest";
import { portalMismatchMessage, resolvePortalTab, roleAllowedInPortal, ROLE_HOME } from "../portal";

describe("dual portal auth", () => {
  it("student portal accepts only students", () => {
    expect(roleAllowedInPortal("student", "student")).toBe(true);
    for (const r of ["hr", "mentor", "staff"]) expect(roleAllowedInPortal(r, "student")).toBe(false);
  });
  it("staff portal accepts HR, mentor and staff, rejects students", () => {
    for (const r of ["hr", "mentor", "staff"]) expect(roleAllowedInPortal(r, "staff")).toBe(true);
    expect(roleAllowedInPortal("student", "staff")).toBe(false);
  });
  it("rejects unknown roles in both portals", () => {
    expect(roleAllowedInPortal("superadmin", "staff")).toBe(false);
    expect(roleAllowedInPortal("", "student")).toBe(false);
  });
  it("mismatch messages point to the right portal", () => {
    expect(portalMismatchMessage("student")).toContain("Staff Portal");
    expect(portalMismatchMessage("staff")).toContain("Student Portal");
  });
  it("login tab defaults to staff and honours the portal param", () => {
    expect(resolvePortalTab(null)).toBe("staff");
    expect(resolvePortalTab(undefined)).toBe("staff");
    expect(resolvePortalTab("student")).toBe("student");
    expect(resolvePortalTab("staff")).toBe("staff");
    expect(resolvePortalTab("bogus")).toBe("staff");
    expect(resolvePortalTab(null, "student")).toBe("student");
  });
  it("role homes cover exactly four roles", () => {
    expect(Object.keys(ROLE_HOME).sort()).toEqual(["hr", "mentor", "staff", "student"]);
  });
});
