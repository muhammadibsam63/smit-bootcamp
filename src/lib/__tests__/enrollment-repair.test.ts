import { describe, expect, it } from "vitest";
import {
  applyEnrollmentRepair,
  enrollmentRepairPlan,
  type EnrollmentStore,
  type RepairFacts,
} from "../enrollment-repair";

const valid: RepairFacts = {
  role: "student",
  accountStatus: "active",
  hasBatchId: true,
  batchFound: true,
  batchStatus: "active",
  bootcampFound: true,
  bootcampStatus: "published",
  campusFound: true,
  bootcampConsistent: true,
  campusConsistent: true,
  enrollmentStatus: null,
  hasProfile: true,
};

describe("enrollmentRepairPlan — qr_self_heal", () => {
  it("creates when enrollment is missing but batch/bootcamp/campus are valid and active", () => {
    expect(enrollmentRepairPlan("qr_self_heal", valid).action).toBe("create");
  });

  it("activates a withdrawn enrollment (drift), does nothing when already active", () => {
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "withdrawn" }).action).toBe("activate");
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "active" }).action).toBe("none");
  });

  it("never auto-reactivates suspended/completed enrollments", () => {
    const suspended = enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "suspended" });
    expect(suspended.action).toBe("blocked");
    expect(suspended.reason).toMatch(/enrollment is suspended/i);
    const completed = enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "completed" });
    expect(completed.action).toBe("blocked");
    expect(completed.reason).toMatch(/enrollment is completed/i);
  });

  it("blocks with precise reasons when linkage is invalid (checking's case: no batch)", () => {
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, hasBatchId: false }).reason).toBe(
      "No batch is assigned to you yet. Ask HR to assign you to a batch."
    );
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, batchFound: false }).reason).toMatch(/batch was not found/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, batchStatus: "planned" }).reason).toMatch(/has not started yet/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, batchStatus: "archived" }).reason).toMatch(/batch is not active/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, bootcampFound: false }).reason).toMatch(/not linked to an active bootcamp/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, bootcampStatus: "archived" }).reason).toMatch(/not linked to an active bootcamp/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, campusFound: false }).reason).toMatch(/not linked to a campus/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, bootcampConsistent: false }).reason).toMatch(/does not match your batch/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, campusConsistent: false }).reason).toMatch(/does not match your batch/i);
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, accountStatus: "suspended" }).reason).toMatch(/not active/i);
  });

  it("does nothing for non-students", () => {
    expect(enrollmentRepairPlan("qr_self_heal", { ...valid, role: "staff" }).action).toBe("none");
    expect(enrollmentRepairPlan("hr_save", { ...valid, role: "mentor" }).action).toBe("none");
  });
});

describe("enrollmentRepairPlan — hr_save", () => {
  it("creates/activates for planned batches too (HR explicitly assigned)", () => {
    expect(enrollmentRepairPlan("hr_save", { ...valid, batchStatus: "planned" }).action).toBe("create");
    expect(
      enrollmentRepairPlan("hr_save", { ...valid, batchStatus: "planned", enrollmentStatus: "withdrawn" }).action
    ).toBe("activate");
  });

  it("blocks archived/completed/cancelled batches", () => {
    for (const batchStatus of ["archived", "completed", "cancelled"]) {
      expect(enrollmentRepairPlan("hr_save", { ...valid, batchStatus }).action).toBe("blocked");
    }
  });

  it("fills a missing profile", () => {
    expect(enrollmentRepairPlan("hr_save", { ...valid, enrollmentStatus: "active", hasProfile: false }).fillProfile).toBe(true);
  });
});

/** In-memory store honouring the unique {studentId, batchId} upsert key. */
function fakeStore(seed: { studentId: string; batchId: string; status: string }[] = []) {
  const rows = seed.map((r) => ({ ...r }));
  const store: EnrollmentStore = {
    async upsertActiveEnrollment(studentId, batchId) {
      const existing = rows.find((r) => r.studentId === studentId && r.batchId === batchId);
      if (existing) {
        existing.status = "active";
        return { created: false };
      }
      rows.push({ studentId, batchId, status: "active" });
      return { created: true };
    },
    async withdrawOtherActive(studentId, keepBatchId) {
      let n = 0;
      for (const r of rows) {
        if (r.studentId === studentId && r.batchId !== keepBatchId && r.status === "active") {
          r.status = "withdrawn";
          n++;
        }
      }
      return n;
    },
  };
  return { rows, store };
}

describe("applyEnrollmentRepair idempotency", () => {
  it("running repair twice creates exactly one enrollment (no duplicates)", async () => {
    const { rows, store } = fakeStore();
    const plan = enrollmentRepairPlan("qr_self_heal", valid);
    const first = await applyEnrollmentRepair(store, plan, "student1", "batch1", "test");
    // Second run: enrollment now active, plan becomes "none".
    const secondPlan = enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "active" });
    const second = await applyEnrollmentRepair(store, secondPlan, "student1", "batch1", "test");
    // Even forcing the same create plan again upserts the same unique key.
    const forced = await applyEnrollmentRepair(store, plan, "student1", "batch1", "test");
    expect(first.created).toBe(true);
    expect(second.changed).toBe(false);
    expect(forced.created).toBe(false);
    expect(rows).toEqual([{ studentId: "student1", batchId: "batch1", status: "active" }]);
  });

  it("withdraws an active enrollment in another batch when repairing to the assigned batch", async () => {
    const { rows, store } = fakeStore([
      { studentId: "student1", batchId: "old-batch", status: "active" },
      { studentId: "student1", batchId: "batch1", status: "withdrawn" },
    ]);
    const plan = enrollmentRepairPlan("qr_self_heal", { ...valid, enrollmentStatus: "withdrawn" });
    const applied = await applyEnrollmentRepair(store, plan, "student1", "batch1", "test");
    expect(applied.withdrawnOthers).toBe(1);
    expect(rows.filter((r) => r.status === "active")).toEqual([
      { studentId: "student1", batchId: "batch1", status: "active" },
    ]);
    expect(rows).toHaveLength(2);
  });

  it("blocked/none plans write nothing", async () => {
    const { rows, store } = fakeStore();
    const blocked = enrollmentRepairPlan("qr_self_heal", { ...valid, hasBatchId: false });
    const applied = await applyEnrollmentRepair(store, blocked, "student1", "batch1", "test");
    expect(applied.changed).toBe(false);
    expect(rows).toEqual([]);
  });
});
