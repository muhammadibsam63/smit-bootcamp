import { describe, expect, it } from "vitest";
import {
  DEFAULT_POLICY,
  attendanceDateKeyForInstant,
  classifyAttendance,
  instantForWallClock,
  nextAction,
  resolvePolicy,
  shiftWindow,
  type ResolvedPolicy,
  type ScopedPolicyCandidate,
} from "@/lib/attendance-policy-engine";

const TZ = "Asia/Karachi"; // UTC+5, no DST
/** Instant for a Karachi wall-clock time on a date. */
const at = (dateKey: string, hhmm: string) => instantForWallClock(dateKey, hhmm, TZ);

const policy = (over: Partial<ResolvedPolicy> = {}): ResolvedPolicy => ({ ...DEFAULT_POLICY, ...over });

describe("resolvePolicy priority", () => {
  const ctx = { userId: "u1", role: "student", batchId: "b1", bootcampId: "bc1", campusId: "c1" };
  const candidates: ScopedPolicyCandidate[] = [
    { scopeType: "org", shiftStart: "09:00", graceMinutes: 5 },
    { scopeType: "campus", scopeId: "c1", shiftStart: "10:00" },
    { scopeType: "bootcamp", scopeId: "bc1", shiftStart: "11:00", graceMinutes: 20 },
    { scopeType: "batch", scopeId: "b1", shiftStart: "12:00" },
    { scopeType: "role", scopeId: "student", graceMinutes: 30 },
    { scopeType: "user", scopeId: "u1", minDurationMinutes: 45 },
    // Non-matching scopes must be ignored entirely.
    { scopeType: "batch", scopeId: "other-batch", shiftStart: "08:00" },
    { scopeType: "role", scopeId: "mentor", graceMinutes: 99 },
    { scopeType: "user", scopeId: "u2", minDurationMinutes: 1 },
    { scopeType: "campus", scopeId: "c1", shiftEnd: "18:00", active: false },
  ];

  it("user > role > batch > bootcamp > campus > org, field by field", () => {
    const { policy: p, sources } = resolvePolicy(candidates, ctx, { timezone: TZ, shiftStart: "17:00" });
    expect(p.shiftStart).toBe("12:00"); // batch beats bootcamp/campus/org/settings
    expect(sources.shiftStart).toBe("batch:b1");
    expect(p.graceMinutes).toBe(30); // role beats bootcamp/org
    expect(sources.graceMinutes).toBe("role:student");
    expect(p.minDurationMinutes).toBe(45); // user scope
    expect(p.shiftEnd).toBe(DEFAULT_POLICY.shiftEnd); // inactive campus policy ignored
  });

  it("falls back to org settings then defaults when nothing matches", () => {
    const { policy: p } = resolvePolicy([], { role: "staff" }, { shiftStart: "16:00", graceMinutes: 10 });
    expect(p.shiftStart).toBe("16:00");
    expect(p.graceMinutes).toBe(10);
    expect(p.minDurationMinutes).toBe(DEFAULT_POLICY.minDurationMinutes);
  });

  it("same-scope conflict: most recently updated wins and is reported", () => {
    const { policy: p, conflicts } = resolvePolicy(
      [
        { scopeType: "batch", scopeId: "b1", graceMinutes: 10, updatedAt: "2026-12-01T00:00:00Z" },
        { scopeType: "batch", scopeId: "b1", graceMinutes: 25, updatedAt: "2026-12-10T00:00:00Z" },
      ],
      ctx
    );
    expect(p.graceMinutes).toBe(25);
    expect(conflicts.join(" ")).toContain("graceMinutes");
  });
});

describe("late math and classification", () => {
  const p = policy(); // 17:00–23:00, grace 15, min 120
  const day = "2026-12-21";

  it("lateMinutes = check-in − start − grace", () => {
    const c = classifyAttendance({ dateKey: day, checkInAt: at(day, "17:40") }, p, at(day, "18:00"));
    expect(c.lateMinutes).toBe(25);
    expect(c.isLate).toBe(true);
    expect(c.classification).toBe("Late");
    expect(c.durationMinutes).toBeNull(); // duration only when completed
  });

  it("within grace is On Time with zero late minutes", () => {
    const c = classifyAttendance({ dateKey: day, checkInAt: at(day, "17:15") }, p, at(day, "18:00"));
    expect(c.lateMinutes).toBe(0);
    expect(c.classification).toBe("On Time");
  });

  it("lateThreshold tolerates delay beyond grace but still reports lateMinutes", () => {
    const c = classifyAttendance(
      { dateKey: day, checkInAt: at(day, "17:40") },
      policy({ lateThresholdMinutes: 30 }),
      at(day, "18:00")
    );
    expect(c.lateMinutes).toBe(25);
    expect(c.isLate).toBe(false);
    expect(c.classification).toBe("On Time");
  });

  it("completed day reports duration and keeps late flag", () => {
    const c = classifyAttendance(
      { dateKey: day, checkInAt: at(day, "17:40"), checkOutAt: at(day, "22:40") },
      p,
      at(day, "23:30")
    );
    expect(c.classification).toBe("Completed");
    expect(c.durationMinutes).toBe(300);
    expect(c.lateMinutes).toBe(25);
    expect(c.flags).toContain("late");
  });

  it("absent only after the window closes; explicit absent wins immediately", () => {
    expect(classifyAttendance({ dateKey: day }, p, at(day, "16:00")).classification).toBe("Not Yet Expected");
    expect(classifyAttendance({ dateKey: day }, p, at(day, "18:00")).classification).toBe("Awaiting Check-In");
    expect(classifyAttendance({ dateKey: day }, p, at(day, "23:30")).classification).toBe("Absent");
    expect(classifyAttendance({ dateKey: day, status: "absent" }, p, at(day, "18:00")).classification).toBe("Absent");
  });

  it("leave / excused / holiday / weekly off / pending review", () => {
    const now = at(day, "18:00");
    expect(classifyAttendance({ dateKey: day, leaveStatus: "approved" }, p, now).classification).toBe("Approved Leave");
    expect(classifyAttendance({ dateKey: day, excused: true }, p, now).classification).toBe("Excused");
    expect(classifyAttendance({ dateKey: day, nonWorkingDay: "holiday" }, p, now).classification).toBe("Holiday");
    expect(classifyAttendance({ dateKey: day, nonWorkingDay: "weekly_off" }, p, now).classification).toBe("Weekly Off");
    expect(classifyAttendance({ dateKey: day, leaveStatus: "pending" }, p, now).classification).toBe("Pending Review");
    // Weekly-off day from policy (2026-12-21 is a Monday).
    const mondayOff = policy({ weeklyOffDays: [1] });
    expect(classifyAttendance({ dateKey: day }, mondayOff, now).classification).toBe("Weekly Off");
  });

  it("missing checkout after shift end; pending-review policy routes to review", () => {
    const input = { dateKey: day, checkInAt: at(day, "17:05") };
    expect(classifyAttendance(input, p, at(day, "23:30")).classification).toBe("Missing Checkout");
    expect(
      classifyAttendance(input, policy({ missingCheckoutPolicy: "pending_review" }), at(day, "23:30")).classification
    ).toBe("Pending Review");
  });

  it("early checkout classification honours the rule", () => {
    const input = { dateKey: day, checkInAt: at(day, "17:00"), checkOutAt: at(day, "18:00") }; // 60 < min 120
    expect(classifyAttendance(input, policy({ earlyCheckoutRule: "flag" }), at(day, "19:00")).classification).toBe(
      "Early Checkout"
    );
    expect(classifyAttendance(input, policy({ earlyCheckoutRule: "allow" }), at(day, "19:00")).classification).toBe(
      "Completed"
    );
    const c = classifyAttendance(input, policy({ earlyCheckoutRule: "flag" }), at(day, "19:00"));
    expect(c.earlyCheckoutMinutes).toBe(60);
  });

  it("overtime beyond scheduled duration", () => {
    const c = classifyAttendance(
      { dateKey: day, checkInAt: at(day, "17:00"), checkOutAt: at(day, "23:45") },
      policy({ checkoutDeadline: "23:30" }),
      at(day, "23:50")
    );
    expect(c.durationMinutes).toBe(405);
    expect(c.overtimeMinutes).toBe(45); // scheduled 360
    expect(c.flags).toContain("checkout_after_deadline");
  });
});

describe("midnight-crossing shift", () => {
  const night = policy({ shiftStart: "22:00", shiftEnd: "06:00", graceMinutes: 15, minDurationMinutes: 240 });
  const day = "2026-12-21";

  it("window rolls end, earliest checkout and deadline to the next day", () => {
    const win = shiftWindow({ ...night, earliestCheckout: "05:00", checkoutDeadline: "07:00" }, day);
    expect(win.overnight).toBe(true);
    expect(win.scheduledMinutes).toBe(480);
    expect(win.endAt.getTime()).toBe(at("2026-12-22", "06:00").getTime());
    expect(win.earliestCheckoutAt?.getTime()).toBe(at("2026-12-22", "05:00").getTime());
    expect(win.checkoutDeadlineAt?.getTime()).toBe(at("2026-12-22", "07:00").getTime());
  });

  it("after-midnight instant belongs to the shift-start date", () => {
    expect(attendanceDateKeyForInstant(at("2026-12-22", "01:30"), night)).toBe(day);
    expect(attendanceDateKeyForInstant(at(day, "21:45"), night)).toBe(day);
    expect(attendanceDateKeyForInstant(at("2026-12-22", "12:00"), night)).toBe("2026-12-22");
  });

  it("check-in before midnight, check-out after: completed with full duration", () => {
    const c = classifyAttendance(
      { dateKey: day, checkInAt: at(day, "22:10"), checkOutAt: at("2026-12-22", "06:10") },
      night,
      at("2026-12-22", "06:30")
    );
    expect(c.classification).toBe("Completed");
    expect(c.durationMinutes).toBe(480);
    expect(c.lateMinutes).toBe(0);
  });

  it("still checked in after midnight is not missing checkout", () => {
    const c = classifyAttendance({ dateKey: day, checkInAt: at(day, "22:05") }, night, at("2026-12-22", "02:00"));
    expect(c.classification).toBe("On Time");
  });
});

describe("state machine / nextAction", () => {
  const p = policy(); // min 120, rule reject
  const day = "2026-12-21";

  it("NOT_STARTED → check_in; before opens → CHECKIN_NOT_YET_OPEN", () => {
    expect(nextAction(null, p, at(day, "16:45"), day)).toMatchObject({ state: "NOT_STARTED", action: "check_in" });
    expect(nextAction(null, p, at(day, "16:00"), day)).toMatchObject({
      state: "NOT_STARTED",
      action: "none",
      code: "CHECKIN_NOT_YET_OPEN",
    });
  });

  it("checkout too early: min duration gates with CHECKOUT_NOT_YET_AVAILABLE", () => {
    const existing = { checkInAt: at(day, "17:00") };
    const early = nextAction(existing, p, at(day, "18:00"), day);
    expect(early.state).toBe("CHECKED_IN");
    expect(early.checkoutAvailable).toBe(false);
    expect(early.code).toBe("CHECKOUT_NOT_YET_AVAILABLE");
    expect(early.checkoutAvailableAt?.getTime()).toBe(at(day, "19:00").getTime());
    const ok = nextAction(existing, p, at(day, "19:00"), day);
    expect(ok.checkoutAvailable).toBe(true);
    expect(ok.code).toBeNull();
  });

  it("earliestCheckout clock time can push availability past min duration", () => {
    const withEarliest = policy({ earliestCheckout: "21:00" });
    const a = nextAction({ checkInAt: at(day, "17:00") }, withEarliest, at(day, "20:00"), day);
    expect(a.checkoutAvailable).toBe(false);
    expect(a.checkoutAvailableAt?.getTime()).toBe(at(day, "21:00").getTime());
  });

  it("flag rule allows early checkout (classified, not rejected)", () => {
    const a = nextAction({ checkInAt: at(day, "17:00") }, policy({ earlyCheckoutRule: "flag" }), at(day, "17:30"), day);
    expect(a.checkoutAvailable).toBe(true);
    expect(a.code).toBeNull();
  });

  it("multi-session off: checked out means COMPLETED, no further action", () => {
    const existing = { checkInAt: at(day, "17:00"), checkOutAt: at(day, "22:00") };
    expect(nextAction(existing, p, at(day, "22:30"), day)).toMatchObject({ state: "COMPLETED", action: "complete" });
  });

  it("multi-session on: CHECKED_OUT may start another session", () => {
    const existing = { checkInAt: at(day, "17:00"), checkOutAt: at(day, "19:30") };
    expect(nextAction(existing, policy({ multipleSessions: true }), at(day, "20:00"), day)).toMatchObject({
      state: "CHECKED_OUT",
      action: "check_in",
    });
  });
});
