export type BatchOption = {
  _id: string;
  name: string;
  code?: string;
  status?: string;
  bootcampId?: string | { _id: string; name?: string } | null;
  campusId?: string | { _id: string; name?: string } | null;
};

const idOf = (v: BatchOption["bootcampId"]) => (v ? String(typeof v === "object" ? v._id : v) : "");
const nameOf = (v: BatchOption["bootcampId"]) => (v && typeof v === "object" ? v.name || "" : "");

export function batchLabel(b: BatchOption): string {
  const parts = [`${b.name}${b.code ? ` (${b.code})` : ""}`];
  if (nameOf(b.bootcampId)) parts.push(nameOf(b.bootcampId));
  if (nameOf(b.campusId)) parts.push(nameOf(b.campusId));
  return parts.join(" · ");
}

/**
 * Batches HR may assign to a student: planned/active only, and ONLY batches
 * linked to the selected bootcamp and (when selected) the selected campus.
 *
 * There is deliberately NO fallback to other bootcamps' batches. The old
 * fallback let HR assign e.g. a Mobile App Dev batch to a Blockchain 8.0
 * student, after which enrollment/QR disagreed with the student's
 * bootcamp. When nothing matches, the UI must show create guidance
 * (see noBatchGuidance) instead of offering a wrong batch.
 *
 * `fallback` is kept in the return shape for existing callers and is
 * always false now.
 */
export function eligibleBatches(
  batches: BatchOption[],
  bootcampId?: string,
  campusId?: string,
  _opts?: { strict?: boolean }
): { options: BatchOption[]; fallback: boolean } {
  let options = (batches || []).filter((b) => b.status === "planned" || b.status === "active");
  if (bootcampId) options = options.filter((b) => idOf(b.bootcampId) === bootcampId);
  if (campusId) options = options.filter((b) => idOf(b.campusId) === campusId);
  return { options, fallback: false };
}

/** Basic-English guidance shown when no batch matches the selection. */
export function noBatchGuidance(bootcampName?: string | null, campusName?: string | null): string {
  const bootcamp = bootcampName?.trim();
  const campus = campusName?.trim();
  if (bootcamp && campus) return `No batch exists for ${bootcamp} at ${campus}. Create a batch first.`;
  if (bootcamp) return `No batch exists for ${bootcamp}. Create a batch first.`;
  if (campus) return `No batch exists at ${campus}. Create a batch first.`;
  return "No batch exists yet. Create a batch first.";
}
