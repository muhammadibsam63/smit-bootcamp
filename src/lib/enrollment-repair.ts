import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth/session";

/**
 * Enrollment repair.
 *
 * Root cause of "No active enrollment found" for students who DO have a
 * batch: `User.batchId` and the `Enrollment` record could drift apart
 * (batch set on the user only, enrollment withdrawn by an earlier change,
 * activation upsert that never re-activated a withdrawn row, ...). The QR
 * eligibility check reads Enrollment, so the student was blocked even
 * though HR had assigned a batch.
 *
 * Repair is idempotent: Enrollment has a unique {studentId, batchId}
 * index and every write here is an upsert on that key, so running repair
 * twice (or concurrently) can never create a duplicate.
 *
 * Two modes:
 *  - "hr_save": HR explicitly saved the user. A planned or active batch is
 *    enough; bootcamp/campus are synced from the batch (batch is the
 *    source of truth, same as the user create/edit APIs).
 *  - "qr_self_heal": server-side self-heal during the student's own QR
 *    eligibility check. Stricter: only when batch, bootcamp AND campus
 *    are all present, consistent with the user record, and active
 *    (batch status "active", bootcamp not archived). Anything ambiguous
 *    is left untouched and reported as a precise error instead.
 *
 * A "suspended" or "completed" enrollment is never auto-reactivated:
 * those are deliberate HR decisions. Only a missing or "withdrawn"
 * enrollment (the drift states) is created/activated.
 */

export type RepairMode = "hr_save" | "qr_self_heal";

export interface RepairFacts {
  role?: string | null;
  accountStatus?: string | null;
  deletedAt?: Date | string | null;
  /** User.batchId present. */
  hasBatchId?: boolean;
  /** Batch record found for User.batchId. */
  batchFound?: boolean;
  batchStatus?: string | null;
  /** Batch.bootcampId present and the bootcamp record exists. */
  bootcampFound?: boolean;
  bootcampStatus?: string | null;
  /** Batch.campusId present and the campus record exists. */
  campusFound?: boolean;
  /** User.bootcampId is unset or equals Batch.bootcampId. */
  bootcampConsistent?: boolean;
  /** User.campusId is unset or equals Batch.campusId. */
  campusConsistent?: boolean;
  /** Status of the Enrollment row for {student, batch}, null = missing. */
  enrollmentStatus?: string | null;
  /** User.profile subdocument exists. */
  hasProfile?: boolean;
}

export type RepairAction = "none" | "create" | "activate" | "blocked";

export interface RepairPlan {
  action: RepairAction;
  /** Precise basic-English reason when action is "blocked". */
  reason: string | null;
  /** Fill missing user.bootcampId / campusId / profile from the batch. */
  fillProfile: boolean;
}

const ASSIGNABLE_BATCH = ["planned", "active"];

export function enrollmentRepairPlan(mode: RepairMode, facts: RepairFacts): RepairPlan {
  const blocked = (reason: string): RepairPlan => ({ action: "blocked", reason, fillProfile: false });
  const fillProfile = !facts.hasProfile;

  if (facts.role !== "student") return { action: "none", reason: null, fillProfile: false };
  if (!facts.hasBatchId) {
    return blocked("No batch is assigned to you yet. Ask HR to assign you to a batch.");
  }
  if (!facts.batchFound) {
    return blocked("Your assigned batch was not found. Ask HR to assign you to a batch again.");
  }
  if (mode === "qr_self_heal") {
    if (facts.deletedAt || facts.accountStatus !== "active") {
      return blocked("Your account is not active. Ask HR to reactivate your account.");
    }
    if (facts.batchStatus !== "active") {
      return blocked(
        facts.batchStatus === "planned"
          ? "Your batch has not started yet. Ask HR when your batch will become active."
          : "Your batch is not active. Ask HR to check your batch assignment."
      );
    }
    if (!facts.bootcampFound || facts.bootcampStatus === "archived") {
      return blocked("Your batch is not linked to an active bootcamp. Ask HR to check your batch.");
    }
    if (!facts.campusFound) {
      return blocked("Your batch is not linked to a campus. Ask HR to add a campus to your batch.");
    }
    if (!facts.bootcampConsistent || !facts.campusConsistent) {
      return blocked("Your bootcamp or campus does not match your batch. Ask HR to check your assignment.");
    }
  } else if (!ASSIGNABLE_BATCH.includes(facts.batchStatus || "")) {
    return blocked("This batch is not active. Choose a planned or active batch.");
  }

  if (facts.enrollmentStatus === "active") return { action: "none", reason: null, fillProfile };
  if (facts.enrollmentStatus === "suspended") {
    return blocked("Your enrollment is suspended. Ask HR to reactivate your enrollment.");
  }
  if (facts.enrollmentStatus === "completed") {
    return blocked("Your enrollment is completed. Ask HR to assign you to a new batch.");
  }
  if (!facts.enrollmentStatus) return { action: "create", reason: null, fillProfile: true };
  // "withdrawn" (or any other drift state) with a batch still assigned.
  return { action: "activate", reason: null, fillProfile: true };
}

/* ------------------------------------------------------------------ */
/* Store abstraction so idempotency is unit-testable without Mongo.    */
/* ------------------------------------------------------------------ */

export interface EnrollmentStore {
  /** Upsert the {studentId, batchId} enrollment to active. Returns true if a row was created. */
  upsertActiveEnrollment(studentId: string, batchId: string, note: string, by?: string): Promise<{ created: boolean }>;
  /** Withdraw active enrollments in other batches. Returns how many changed. */
  withdrawOtherActive(studentId: string, keepBatchId: string, note: string, by?: string): Promise<number>;
}

export const mongooseEnrollmentStore: EnrollmentStore = {
  async upsertActiveEnrollment(studentId, batchId, note, by) {
    const res: any = await Enrollment.updateOne(
      { studentId, batchId },
      {
        $set: { status: "active" },
        $setOnInsert: { enrolledAt: new Date() },
        $push: { history: { status: "active", at: new Date(), by, note } },
      },
      { upsert: true }
    );
    return { created: !!res?.upsertedCount };
  },
  async withdrawOtherActive(studentId, keepBatchId, note, by) {
    const res: any = await Enrollment.updateMany(
      { studentId, batchId: { $ne: keepBatchId }, status: "active" },
      {
        $set: { status: "withdrawn" },
        $push: { history: { status: "withdrawn", at: new Date(), by, note } },
      }
    );
    return res?.modifiedCount ?? 0;
  },
};

/**
 * Applies a repair plan's enrollment writes. Safe to call repeatedly:
 * the upsert key is the unique {studentId, batchId} pair.
 */
export async function applyEnrollmentRepair(
  store: EnrollmentStore,
  plan: RepairPlan,
  studentId: string,
  batchId: string,
  note: string,
  by?: string
): Promise<{ changed: boolean; created: boolean; withdrawnOthers: number }> {
  if (plan.action !== "create" && plan.action !== "activate") {
    return { changed: false, created: false, withdrawnOthers: 0 };
  }
  const withdrawnOthers = await store.withdrawOtherActive(studentId, batchId, note, by);
  const { created } = await store.upsertActiveEnrollment(studentId, batchId, note, by);
  return { changed: true, created, withdrawnOthers };
}

export interface RepairResult {
  plan: RepairPlan;
  /** True when an enrollment row was created/activated or the profile was filled. */
  repaired: boolean;
  batch: any | null;
  bootcamp: any | null;
  campus: any | null;
}

/**
 * Loads the student's batch/bootcamp/campus/enrollment, plans the repair
 * and applies it when allowed. Audit-logs only when something changed.
 * `user` is a Mongoose User document (mutated + saved when profile fields
 * are filled).
 */
export async function ensureStudentEnrollment(
  user: any,
  opts: { mode: RepairMode; actor?: SessionUser | null; ip?: string }
): Promise<RepairResult> {
  const none: RepairResult = {
    plan: { action: "none", reason: null, fillProfile: false },
    repaired: false,
    batch: null,
    bootcamp: null,
    campus: null,
  };
  if (!user || user.role !== "student") return none;

  const batch = user.batchId ? await Batch.findById(user.batchId).catch(() => null) : null;
  const bootcamp = batch?.bootcampId ? await Bootcamp.findById(batch.bootcampId).catch(() => null) : null;
  const campus = batch?.campusId ? await Campus.findById(batch.campusId).catch(() => null) : null;
  const enrollment = batch
    ? await Enrollment.findOne({ studentId: user._id, batchId: batch._id }).select("status").lean()
    : null;

  const plan = enrollmentRepairPlan(opts.mode, {
    role: user.role,
    accountStatus: user.status,
    deletedAt: user.deletedAt ?? null,
    hasBatchId: !!user.batchId,
    batchFound: !!batch,
    batchStatus: batch?.status ?? null,
    bootcampFound: !!bootcamp,
    bootcampStatus: bootcamp?.status ?? null,
    campusFound: !!campus,
    bootcampConsistent: !user.bootcampId || String(user.bootcampId) === String(batch?.bootcampId ?? ""),
    campusConsistent: !user.campusId || String(user.campusId) === String(batch?.campusId ?? ""),
    enrollmentStatus: (enrollment as any)?.status ?? null,
    hasProfile: !!user.profile,
  });

  let repaired = false;
  if (batch && (plan.action === "create" || plan.action === "activate")) {
    const note =
      opts.mode === "hr_save" ? "Enrollment repaired on HR save" : "Enrollment self-healed at QR check";
    const applied = await applyEnrollmentRepair(
      mongooseEnrollmentStore,
      plan,
      String(user._id),
      String(batch._id),
      note,
      opts.actor?.id
    );
    repaired = applied.changed;
  }

  // Fill a missing profile / bootcamp / campus from the batch so the
  // student record, dropdown and QR header all agree. Never overwrite a
  // conflicting value in self-heal mode (the plan blocks that case).
  if (batch && plan.action !== "blocked") {
    let dirty = false;
    if (!user.profile) {
      user.profile = {};
      dirty = true;
    }
    if (!user.bootcampId && batch.bootcampId) {
      user.bootcampId = batch.bootcampId;
      dirty = true;
    }
    if (!user.campusId && batch.campusId) {
      user.campusId = batch.campusId;
      dirty = true;
    }
    if (dirty) {
      await User.updateOne(
        { _id: user._id },
        { $set: { profile: user.profile, bootcampId: user.bootcampId, campusId: user.campusId } }
      );
      repaired = true;
    }
  }

  if (repaired) {
    await audit(
      opts.actor ?? null,
      "enrollment.repaired",
      "User",
      String(user._id),
      {
        mode: opts.mode,
        action: plan.action,
        batchId: batch ? String(batch._id) : null,
        batchName: batch?.name ?? null,
      },
      opts.ip,
      { sourceModule: "enrollment" }
    ).catch(() => {});
  }

  return { plan, repaired, batch, bootcamp, campus };
}
