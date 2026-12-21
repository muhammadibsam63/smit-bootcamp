import { describe, expect, it } from "vitest";
import { eligibilityError, personalQrState, userCode } from "@/lib/personal-qr";

const active = { accountStatus: "active" };

describe("attendance eligibility", () => {
  it("student: requires active enrollment, active batch and bootcamp", () => {
    // No batch assigned at all (production "checking" case): precise next step.
    expect(eligibilityError("student", { ...active })).toBe(
      "No batch is assigned to you yet. Ask HR to assign you to a batch."
    );
    // Batch assigned but enrollment missing and self-heal blocked: repair reason wins.
    expect(
      eligibilityError("student", {
        ...active,
        hasAssignedBatch: true,
        repairBlockedReason: "Your batch is not linked to a campus. Ask HR to add a campus to your batch.",
      })
    ).toMatch(/not linked to a campus/i);
    expect(
      eligibilityError("student", { ...active, hasAssignedBatch: true, enrollmentStatus: "suspended" })
    ).toMatch(/enrollment is suspended/i);
    expect(
      eligibilityError("student", { ...active, hasAssignedBatch: true, enrollmentStatus: "completed" })
    ).toMatch(/enrollment is completed/i);
    expect(eligibilityError("student", { ...active, hasActiveEnrollment: true, batchStatus: "planned" })).toMatch(
      /has not started yet/i
    );
    expect(eligibilityError("student", { ...active, hasActiveEnrollment: true, batchStatus: null })).toMatch(
      /batch is not active/i
    );
    expect(
      eligibilityError("student", { ...active, hasActiveEnrollment: true, batchStatus: "active", hasBootcamp: false })
    ).toMatch(/not linked to a bootcamp/i);
    expect(
      eligibilityError("student", { ...active, hasActiveEnrollment: true, batchStatus: "active", hasBootcamp: true })
    ).toBeNull();
  });

  it("staff: requires department, designation or batch assignment", () => {
    expect(eligibilityError("staff", { ...active })).toBe(
      "No staff assignment found. Ask HR to add your department."
    );
    expect(eligibilityError("staff", { ...active, department: "  " })).toMatch(/No staff assignment/);
    expect(eligibilityError("staff", { ...active, department: "Operations" })).toBeNull();
    expect(eligibilityError("staff", { ...active, designation: "Coordinator" })).toBeNull();
    expect(eligibilityError("staff", { ...active, hasBatchId: true })).toBeNull();
  });

  it("mentor: requires a batch assignment", () => {
    expect(eligibilityError("mentor", { ...active })).toBe(
      "No mentor assignment found. Ask HR to assign you to a batch."
    );
    expect(eligibilityError("mentor", { ...active, mentorAssigned: true })).toBeNull();
    expect(eligibilityError("mentor", { ...active, hasBatchId: true })).toBeNull();
    expect(
      eligibilityError("mentor", { ...active, mentorAssigned: true, assignmentBatchStatus: "archived" })
    ).toMatch(/assigned batch is not active/i);
    expect(
      eligibilityError("mentor", { ...active, mentorAssigned: true, assignmentBatchStatus: "active" })
    ).toBeNull();
  });

  it("suspended, deleted and inactive accounts are never eligible", () => {
    const studentFacts = { hasActiveEnrollment: true, batchStatus: "active", hasBootcamp: true };
    expect(eligibilityError("student", { accountStatus: "suspended", ...studentFacts })).toMatch(/suspended/i);
    expect(eligibilityError("staff", { accountStatus: "suspended", department: "Ops" })).toMatch(/suspended/i);
    expect(eligibilityError("mentor", { accountStatus: "deactivated", mentorAssigned: true })).toMatch(/not active/i);
    expect(eligibilityError("student", { ...active, deletedAt: new Date(), ...studentFacts })).toMatch(/not active/i);
    expect(eligibilityError("student", { accountStatus: "pending_verification", ...studentFacts })).toMatch(
      /not active/i
    );
  });

  it("HR displays the QR and is not a scanner", () => {
    expect(eligibilityError("hr", { ...active })).toMatch(/HR accounts display the attendance QR/);
  });
});

describe("attendance state machine", () => {
  const now = new Date("2026-12-19T12:00:00.000Z"); // 17:00 Asia/Karachi
  const minWorked = 120;

  it("no record (or record without check-in) -> check_in", () => {
    expect(personalQrState(null, now, minWorked).action).toBe("check_in");
    expect(personalQrState({ status: "absent" }, now, minWorked).action).toBe("check_in");
    expect(personalQrState(null, now, minWorked).checkout).toBeNull();
  });

  it("checked in, minimum duration met -> check_out eligible", () => {
    const s = personalQrState({ checkInAt: new Date(now.getTime() - 3 * 60 * 60000) }, now, minWorked);
    expect(s.action).toBe("check_out");
    expect(s.checkoutTooEarly).toBe(false);
    expect(s.checkout?.eligible).toBe(true);
  });

  it("checked in too recently -> check_out but too early, with eligibleAt", () => {
    const checkInAt = new Date(now.getTime() - 30 * 60000);
    const s = personalQrState({ checkInAt }, now, minWorked);
    expect(s.action).toBe("check_out");
    expect(s.checkoutTooEarly).toBe(true);
    expect(s.checkout?.eligible).toBe(false);
    expect(s.checkout?.eligibleAt).toBe(new Date(checkInAt.getTime() + minWorked * 60000).toISOString());
    expect(s.message).toMatch(/checkout becomes available/i);
  });

  it("checked in and out -> complete", () => {
    const s = personalQrState(
      { checkInAt: new Date(now.getTime() - 5 * 60 * 60000), checkOutAt: new Date(now.getTime() - 60 * 60000) },
      now,
      minWorked
    );
    expect(s.action).toBe("complete");
    expect(s.message).toMatch(/already complete/i);
  });

});

describe("userCode", () => {
  it("derives SMIT-XXXXXX from the account id", () => {
    expect(userCode("507f1f77bcf86cd799439011")).toBe("SMIT-439011");
    expect(userCode("507f1f77bcf86cd79943abcd")).toBe("SMIT-43ABCD");
    expect(userCode("")).toMatch(/^SMIT-[A-Z0-9]{6}$/);
  });
});


describe("automatic scan decision", () => {
  it("backend decides check-in, check-out, complete automatically", async () => {
    const { personalQrState, confirmationReference } = await import("@/lib/personal-qr");
    const now = new Date("2026-12-21T04:00:00Z");
    expect(personalQrState(null, now, 0).action).toBe("check_in");
    expect(personalQrState({ checkInAt: new Date("2026-12-21T03:00:00Z") } as any, now, 0).action).toBe("check_out");
    expect(personalQrState({ checkInAt: new Date("2026-12-21T03:00:00Z"), checkOutAt: now } as any, now, 0).action).toBe("complete");
    expect(confirmationReference("507f1f77bcf86cd799439011", now)).toBe("ATT-20261221-439011");
  });
});
