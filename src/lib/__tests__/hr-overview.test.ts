import { describe, expect, it } from "vitest";
import {
  addStatus,
  attendanceRate,
  attendanceTotals,
  buildAttention,
  buildTrend,
  capacityUtilization,
  cloudStorageStatus,
  dayLabel,
  emailStatus,
  emptyStatusCounts,
  hrefForTarget,
  humanizeAction,
  isPlausibleCloudName,
  overviewQuerySchema,
  parseDateParam,
  resolveRange,
} from "../hr-overview";

// 2026-12-21 18:49 PKT = 13:49 UTC. Karachi day = 2026-12-21.
const NOW = new Date("2026-12-21T13:49:00.000Z");

describe("overviewQuerySchema", () => {
  it("defaults to 7d", () => {
    expect(overviewQuerySchema.parse({})).toEqual({ range: "7d" });
  });
  it("rejects an unknown range", () => {
    expect(overviewQuerySchema.safeParse({ range: "90d" }).success).toBe(false);
  });
  it("custom requires valid from/to", () => {
    expect(overviewQuerySchema.safeParse({ range: "custom" }).success).toBe(false);
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2026-12-01" }).success).toBe(false);
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "nope", to: "2026-12-01" }).success).toBe(false);
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2026-02-30", to: "2026-12-01" }).success).toBe(false);
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2026-12-01", to: "2026-12-21" }).success).toBe(true);
  });
  it("custom rejects reversed and >366 day spans", () => {
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2026-12-21", to: "2026-12-01" }).success).toBe(false);
    // 2025-01-01..2026-01-01 inclusive = 366 days: allowed. One more day: not.
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2025-01-01", to: "2026-01-01" }).success).toBe(true);
    expect(overviewQuerySchema.safeParse({ range: "custom", from: "2025-01-01", to: "2026-01-02" }).success).toBe(false);
  });
});

describe("parseDateParam", () => {
  it("accepts plain dates, rejects impossible ones", () => {
    expect(parseDateParam("2026-12-01")).toBe("2026-12-01");
    expect(parseDateParam("2026-13-01")).toBeNull();
    expect(parseDateParam("")).toBeNull();
    expect(parseDateParam(null)).toBeNull();
    expect(parseDateParam("21/12/2026")).toBeNull();
  });
  it("converts ISO datetimes to the Karachi calendar day", () => {
    // 2026-12-01T20:00Z is already 2026-12-02 01:00 in Karachi.
    expect(parseDateParam("2026-12-01T20:00:00.000Z", "Asia/Karachi")).toBe("2026-12-02");
    expect(parseDateParam("2026-12-01T20:00:00.000Z", "UTC")).toBe("2026-12-01");
  });
});

describe("resolveRange", () => {
  it("today is the Karachi day even when UTC is still yesterday", () => {
    // 2026-12-21T20:30Z = 2026-12-22 01:30 PKT.
    const r = resolveRange({ range: "today" }, new Date("2026-12-21T20:30:00.000Z"), "Asia/Karachi");
    expect(r.todayKey).toBe("2026-12-22");
    expect(r.fromKey).toBe("2026-12-22");
    expect(r.toKey).toBe("2026-12-22");
    expect(r.start.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(r.endExclusive.toISOString()).toBe("2026-12-23T00:00:00.000Z");
    expect(r.dayKeys).toEqual(["2026-12-22"]);
  });
  it("7d and 30d end today and include today", () => {
    const r7 = resolveRange({ range: "7d" }, NOW, "Asia/Karachi");
    expect(r7.fromKey).toBe("2026-12-15");
    expect(r7.toKey).toBe("2026-12-21");
    expect(r7.dayKeys).toHaveLength(7);
    expect(r7.elapsedDayKeys).toHaveLength(7);
    const r30 = resolveRange({ range: "30d" }, NOW, "Asia/Karachi");
    expect(r30.fromKey).toBe("2026-11-22");
    expect(r30.dayKeys).toHaveLength(30);
  });
  it("custom future days are not elapsed", () => {
    const r = resolveRange({ range: "custom", from: "2026-12-20", to: "2026-12-25" }, NOW, "Asia/Karachi");
    expect(r.dayKeys).toHaveLength(6);
    expect(r.elapsedDayKeys).toEqual(["2026-12-20", "2026-12-21"]);
  });
});

describe("attendance maths", () => {
  it("rate excludes leave and is 0 with no data", () => {
    expect(attendanceRate(0, 0, 0)).toBe(0);
    expect(attendanceRate(8, 1, 1)).toBe(90);
    expect(attendanceRate(1, 0, 2)).toBe(33.3);
  });
  it("absent = explicit + unmarked active students (stats rule)", () => {
    const c = emptyStatusCounts();
    addStatus(c, "present", 6);
    addStatus(c, "late", 1);
    addStatus(c, "leave", 1);
    addStatus(c, "half_day", 1);
    addStatus(c, "excused", 0);
    // 10 active students, 9 marked -> 1 unmarked absent; half-day = present.
    expect(attendanceTotals(c, 10, 1)).toEqual({ present: 7, absent: 1, late: 1, leave: 1, rate: 88.9 });
  });
  it("no absence is inferred for future periods", () => {
    expect(attendanceTotals(emptyStatusCounts(), 10, 0).absent).toBe(0);
  });
  it("trend buckets are labelled and future days stay zero", () => {
    const r = resolveRange({ range: "custom", from: "2026-12-21", to: "2026-12-22" }, NOW, "Asia/Karachi");
    const byDay = new Map([["2026-12-21", { ...emptyStatusCounts(), present: 3, late: 1 }]]);
    expect(buildTrend(r, byDay, 5)).toEqual([
      { label: "21 Dec", present: 3, absent: 1, late: 1 },
      { label: "22 Dec", present: 0, absent: 0, late: 0 },
    ]);
    expect(dayLabel("2026-01-05")).toBe("5 Jan");
  });
});

describe("capacityUtilization", () => {
  it("null without capacity, percentage otherwise", () => {
    expect(capacityUtilization(10, null)).toBeNull();
    expect(capacityUtilization(10, 0)).toBeNull();
    expect(capacityUtilization(25, 50)).toBe(50);
    expect(capacityUtilization(60, 50)).toBe(120);
  });
});

describe("system status from env presence", () => {
  it("email configured via API key or SMTP pair", () => {
    expect(emailStatus({})).toBe("unknown");
    expect(emailStatus({ BREVO_API_KEY: "x" })).toBe("configured");
    expect(emailStatus({ BREVO_SMTP_KEY: "x" })).toBe("unknown");
    expect(emailStatus({ BREVO_SMTP_KEY: "x", BREVO_SMTP_LOGIN: "y" })).toBe("configured");
  });
  it("cloud storage: unknown / partial error / invalid cloud_name error / configured", () => {
    expect(cloudStorageStatus({})).toBe("unknown");
    expect(cloudStorageStatus({ CLOUDINARY_CLOUD_NAME: "mycloud" })).toBe("error");
    const full = { CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" };
    expect(cloudStorageStatus({ ...full, CLOUDINARY_CLOUD_NAME: "someone@gmail.com" })).toBe("error");
    expect(cloudStorageStatus({ ...full, CLOUDINARY_CLOUD_NAME: "https://res.cloudinary.com/x" })).toBe("error");
    expect(cloudStorageStatus({ ...full, CLOUDINARY_CLOUD_NAME: "my-cloud_1" })).toBe("configured");
    expect(isPlausibleCloudName('"mycloud"')).toBe(true);
    expect(isPlausibleCloudName("My Cloud")).toBe(false);
  });
});

describe("activity + attention mapping", () => {
  it("humanizes actions and maps hrefs", () => {
    expect(humanizeAction("batch.student_enrolled")).toBe("Batch student enrolled");
    expect(hrefForTarget("Application", "application.updated")).toBe("/hr/applications");
    expect(hrefForTarget(undefined, "security.mfa_enabled")).toBe("/hr/security");
    expect(hrefForTarget(undefined, "something.else")).toBe("/hr/audit");
  });
  it("attention only includes positive counts, severe first", () => {
    const items = buildAttention(
      {
        pendingApplications: 3,
        unverifiedUsers: 0,
        activeStudentsWithoutEnrollment: 2,
        activeBatchesMissingCampusOrBootcamp: 0,
        batchesOverCapacity: 0,
        lateToday: 4,
      },
      NOW
    );
    expect(items.map((i) => i.id)).toEqual(["students-without-enrollment", "pending-applications", "late-today"]);
    expect(items[0].severity).toBe("high");
    expect(items.every((i) => i.href.startsWith("/hr"))).toBe(true);
    expect(
      buildAttention({
        pendingApplications: 0,
        unverifiedUsers: 0,
        activeStudentsWithoutEnrollment: 0,
        activeBatchesMissingCampusOrBootcamp: 0,
        batchesOverCapacity: 0,
        lateToday: 0,
      })
    ).toEqual([]);
  });
});
