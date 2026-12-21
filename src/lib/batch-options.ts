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
 * Batches HR may assign: planned/active only. Prefer batches matching the
 * selected bootcamp; if none match (e.g. legacy batches linked to another
 * bootcamp record) fall back to all assignable batches so HR is never stuck
 * with an empty dropdown while real batches exist. Campus matches sort first.
 */
export function eligibleBatches(
  batches: BatchOption[],
  bootcampId?: string,
  campusId?: string
): { options: BatchOption[]; fallback: boolean } {
  const assignable = (batches || []).filter((b) => !["archived", "cancelled", "completed"].includes(b.status || ""));
  let options = bootcampId ? assignable.filter((b) => idOf(b.bootcampId) === bootcampId) : assignable;
  let fallback = false;
  if (bootcampId && options.length === 0 && assignable.length > 0) {
    options = assignable;
    fallback = true;
  }
  if (campusId) {
    options = [...options].sort((a, b) => Number(idOf(b.campusId) === campusId) - Number(idOf(a.campusId) === campusId));
  }
  return { options, fallback };
}
