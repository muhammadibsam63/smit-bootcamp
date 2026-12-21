import { describe, expect, it } from "vitest";
import {
  assertHrScanner,
  eligibilityError,
  personalQrState,
  userCode,
  PersonalQrError,
  PERSONAL_QR_TTL_SECONDS,
} from "@/lib/personal-qr";
import { generateChallenge, parseQrPayload, signQrChallenge } from "@/lib/auth/tokens";

const active = { accountStatus: "active" };

describe("personal QR eligibility", () => {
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

  it("HR has no personal QR", () => {
    expect(eligibilityError("hr", { ...active })).toMatch(/HR accounts do not have a personal/);
  });
});

describe("personal QR state machine", () => {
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

  it("uses a 60 second QR lifetime", () => {
    expect(PERSONAL_QR_TTL_SECONDS).toBe(60);
  });
});

describe("personal QR token payload", () => {
  it("round-trips a signed challenge with no personal data", () => {
    const challenge = generateChallenge();
    const payload = signQrChallenge(challenge);
    expect(payload.startsWith("smitqr.")).toBe(true);
    expect(parseQrPayload(payload)).toEqual({ challenge });
  });

  it("rejects invalid, tampered and foreign payloads", () => {
    const payload = signQrChallenge(generateChallenge());
    const [prefix, challenge, sig] = payload.split(".");
    expect(parseQrPayload("")).toBeNull();
    expect(parseQrPayload("not-a-qr-code")).toBeNull();
    expect(parseQrPayload(`${prefix}.${challenge}`)).toBeNull();
    expect(parseQrPayload(`${prefix}.${challenge}.${sig}x`)).toBeNull();
    expect(parseQrPayload(`${prefix}.${generateChallenge()}.${sig}`)).toBeNull();
    expect(parseQrPayload(`other.${challenge}.${sig}`)).toBeNull();
    expect(parseQrPayload("x".repeat(300))).toBeNull();
  });
});

describe("userCode", () => {
  it("derives SMIT-XXXXXX from the account id", () => {
    expect(userCode("507f1f77bcf86cd799439011")).toBe("SMIT-439011");
    expect(userCode("507f1f77bcf86cd79943abcd")).toBe("SMIT-43ABCD");
    expect(userCode("")).toMatch(/^SMIT-[A-Z0-9]{6}$/);
  });
});


describe("HR-only scanning", () => {
  const session = (role: string) =>
    ({ id: "u1", email: "a@b.c", name: "A", role, permissions: ["attendance.qr.scan"], permissionsCustomized: true }) as any;

  it("allows HR", () => {
    expect(() => assertHrScanner(session("hr"))).not.toThrow();
  });

  it("hard-denies student/staff/mentor even with a scan permission (scan != attendance)", () => {
    for (const role of ["student", "staff", "mentor"]) {
      try {
        assertHrScanner(session(role));
        expect.unreachable(`${role} must not scan`);
      } catch (e) {
        expect(e).toBeInstanceOf(PersonalQrError);
        expect((e as PersonalQrError).status).toBe(403);
        expect((e as PersonalQrError).code).toBe("HR_ONLY_SCAN");
        expect((e as Error).message).toBe("Only HR can scan attendance QR codes.");
      }
    }
  });
});

describe("automatic scan decision", () => {
  it("backend decides check-in, check-out, complete without HR choice", async () => {
    const { personalQrState, confirmationReference } = await import("@/lib/personal-qr");
    const now = new Date("2026-12-21T04:00:00Z");
    expect(personalQrState(null, now, 0).action).toBe("check_in");
    expect(personalQrState({ checkInAt: new Date("2026-12-21T03:00:00Z") } as any, now, 0).action).toBe("check_out");
    expect(personalQrState({ checkInAt: new Date("2026-12-21T03:00:00Z"), checkOutAt: now } as any, now, 0).action).toBe("complete");
    expect(confirmationReference("507f1f77bcf86cd799439011", now)).toBe("ATT-20261221-439011");
  });
});
