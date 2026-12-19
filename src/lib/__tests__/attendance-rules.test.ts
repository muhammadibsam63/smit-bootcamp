import { describe, expect, it } from "vitest";
import {
  canCheckIn,
  canCheckOut,
  checkoutState,
  computeWorkedMinutes,
  dateKeyToUtc,
  evaluateCheckInStatus,
  isOvernightShift,
  nextQrAction,
} from "@/lib/attendance-rules";
import { dayStartInTz, formatHHMM, haversineMeters, isValidCoord, shiftInfo, tzDateKey } from "@/lib/attendance";

const policy = { timezone: "Asia/Karachi", shiftStart: "17:00", shiftEnd: "23:00", graceMinutes: 15 };

describe("attendance rule engine", () => {
  it("marks check-in within the grace period as present", () => {
    // 17:10 PKT = 12:10 UTC
    expect(evaluateCheckInStatus(new Date("2026-12-17T12:10:00Z"), policy)).toBe("present");
  });

  it("marks check-in after shift start + grace as late", () => {
    // 17:16 PKT = 12:16 UTC
    expect(evaluateCheckInStatus(new Date("2026-12-17T12:16:00Z"), policy)).toBe("late");
    // 18:30 PKT
    expect(evaluateCheckInStatus(new Date("2026-12-17T13:30:00Z"), policy)).toBe("late");
  });

  it("detects overnight shifts and does not mark the after-midnight part late", () => {
    const night = { timezone: "Asia/Karachi", shiftStart: "22:00", shiftEnd: "06:00", graceMinutes: 15 };
    expect(isOvernightShift(night)).toBe(true);
    expect(isOvernightShift(policy)).toBe(false);
    // 01:00 PKT = 20:00 UTC previous day -> still within after-midnight shift window
    expect(evaluateCheckInStatus(new Date("2026-12-16T20:00:00Z"), night)).toBe("present");
    // 22:10 PKT -> inside grace
    expect(evaluateCheckInStatus(new Date("2026-12-17T17:10:00Z"), night)).toBe("present");
    // 22:20 PKT -> late
    expect(evaluateCheckInStatus(new Date("2026-12-17T17:20:00Z"), night)).toBe("late");
  });

  it("prevents duplicate check-in and checkout without check-in", () => {
    expect(canCheckIn({ checkInAt: new Date() }).ok).toBe(false);
    expect(canCheckIn(null).ok).toBe(true);
    expect(canCheckOut(null).ok).toBe(false);
    expect(canCheckOut({ checkInAt: new Date(), checkOutAt: new Date() }).ok).toBe(false);
    const now = new Date("2026-12-17T13:00:00Z");
    expect(canCheckOut({ checkInAt: new Date("2026-12-17T12:00:00Z") }, now).ok).toBe(true);
    // check-in in the future must block checkout
    expect(canCheckOut({ checkInAt: new Date("2026-12-17T14:00:00Z") }, now).ok).toBe(false);
  });

  it("enforces the minimum working duration before check-out", () => {
    const checkInAt = new Date("2026-12-17T12:12:00Z"); // 5:12 PM PKT
    // 6:50 PM PKT = 110 minutes later -> blocked
    const early = new Date("2026-12-17T13:50:00Z");
    const blocked = canCheckOut({ checkInAt }, early, 120);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain("after completing 2 hours");
    // 7:12 PM PKT = exactly 120 minutes -> allowed
    expect(canCheckOut({ checkInAt }, new Date("2026-12-17T14:12:00Z"), 120).ok).toBe(true);
    // 11:00 PM PKT = shift end, still allowed without any extra wait
    expect(canCheckOut({ checkInAt }, new Date("2026-12-17T18:00:00Z"), 120).ok).toBe(true);
    // check-out state message for UI
    const state = checkoutState({ checkInAt }, early, 120);
    expect(state.eligible).toBe(false);
    expect(state.message).toContain("completing 2 hours");
    const ready = checkoutState({ checkInAt }, new Date("2026-12-17T14:12:00Z"), 120);
    expect(ready.eligible).toBe(true);
    expect(ready.message).toBe("Checkout is now available.");
  });

  it("computes worked minutes and never returns negative values", () => {
    expect(computeWorkedMinutes("2026-12-17T12:00:00Z", "2026-12-17T15:30:00Z")).toBe(210);
    expect(computeWorkedMinutes("2026-12-17T15:00:00Z", "2026-12-17T12:00:00Z")).toBe(0);
  });

  it("determines the next QR action from today's record", () => {
    expect(nextQrAction(null)).toBe("check_in");
    expect(nextQrAction({ checkInAt: new Date() })).toBe("check_out");
    expect(nextQrAction({ checkInAt: new Date(), checkOutAt: new Date() })).toBe("complete");
  });

  it("maps a date key to the Asia/Karachi attendance day in UTC", () => {
    const d = dateKeyToUtc("2026-12-17", "Asia/Karachi");
    expect(d?.toISOString()).toBe("2026-12-17T00:00:00.000Z");
    expect(dateKeyToUtc("bad-date")).toBeNull();
  });

  it("handles timezone display and shift helpers", () => {
    expect(tzDateKey(new Date("2026-12-17T18:30:00Z"), "Asia/Karachi")).toBe("2026-12-17");
    expect(tzDateKey(new Date("2026-12-17T20:30:00Z"), "Asia/Karachi")).toBe("2026-12-18");
    expect(formatHHMM("17:00")).toBe("5:00 PM");
    expect(dayStartInTz(new Date("2026-12-17T18:30:00Z"), "Asia/Karachi").toISOString()).toBe("2026-12-17T00:00:00.000Z");
    const s = shiftInfo(new Date("2026-12-17T12:20:00Z"), policy);
    expect(s.isLate).toBe(true);
    expect(s.inShift).toBe(true);
  });

  it("validates coordinates and computes geofence distance", () => {
    expect(isValidCoord(24.8607, 67.0011)).toBe(true);
    expect(isValidCoord(0, 0)).toBe(false);
    expect(isValidCoord(91, 10)).toBe(false);
    const d = haversineMeters(24.8607, 67.0011, 24.8607, 67.0011);
    expect(d).toBe(0);
    expect(haversineMeters(24.8607, 67.0011, 24.87, 67.0011)).toBeGreaterThan(500);
  });
});

describe("shift window enforcement", () => {
  it("allows scans from 30 minutes before shift start to 60 minutes after shift end", async () => {
    const { isWithinShiftWindow } = await import("@/lib/attendance-rules");
    // 16:29 PKT = 11:29 UTC -> too early for a 17:00 shift
    expect(isWithinShiftWindow(new Date("2026-12-17T11:29:00Z"), policy)).toBe(false);
    // 16:31 PKT = 11:31 UTC -> inside early window
    expect(isWithinShiftWindow(new Date("2026-12-17T11:31:00Z"), policy)).toBe(true);
    // 23:59 PKT = 18:59 UTC -> inside late grace
    expect(isWithinShiftWindow(new Date("2026-12-17T18:59:00Z"), policy)).toBe(true);
    // 00:01 PKT = 19:01 UTC -> after late grace
    expect(isWithinShiftWindow(new Date("2026-12-17T19:01:00Z"), policy)).toBe(false);
  });

  it("handles overnight shifts across midnight", async () => {
    const { isWithinShiftWindow } = await import("@/lib/attendance-rules");
    const night = { timezone: "Asia/Karachi", shiftStart: "22:00", shiftEnd: "06:00", graceMinutes: 15 };
    // 05:59 PKT = 00:59 UTC -> inside the shift
    expect(isWithinShiftWindow(new Date("2026-12-17T00:59:00Z"), night)).toBe(true);
    // 14:00 PKT = 09:00 UTC -> outside the shift
    expect(isWithinShiftWindow(new Date("2026-12-17T09:00:00Z"), night)).toBe(false);
  });
});
