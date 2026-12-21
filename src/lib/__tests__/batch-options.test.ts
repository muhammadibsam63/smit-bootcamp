import { describe, expect, it } from "vitest";
import { batchLabel, eligibleBatches, noBatchGuidance } from "../batch-options";

// Mirrors production evidence: Blockchain student, but the only batches
// belong to other bootcamps.
const batches = [
  { _id: "b1", name: "Main Campus Batch 1", code: "BC8-1", status: "active", bootcampId: { _id: "bc-blockchain", name: "Blockchain 8.0" }, campusId: { _id: "c-main", name: "Main Campus" } },
  { _id: "b2", name: "Mobile 2026 Batch A", code: "MOB-A", status: "active", bootcampId: { _id: "bc-mobile", name: "Mobile App Dev" }, campusId: { _id: "c-main", name: "Main Campus" } },
  { _id: "b3", name: "FSWD 2026 Batch A", code: "FSWD-A", status: "planned", bootcampId: { _id: "bc-fswd", name: "Full Stack" }, campusId: { _id: "c-main", name: "Main Campus" } },
  { _id: "b4", name: "Old Blockchain", code: "BC-OLD", status: "archived", bootcampId: "bc-blockchain", campusId: "c-main" },
  { _id: "b5", name: "Blockchain Other Campus", code: "BC8-2", status: "active", bootcampId: "bc-blockchain", campusId: "c-other" },
  { _id: "b6", name: "Blockchain No Campus", code: "BC8-3", status: "active", bootcampId: "bc-blockchain", campusId: null },
  { _id: "b7", name: "Done Blockchain", code: "BC8-4", status: "completed", bootcampId: "bc-blockchain", campusId: "c-main" },
];

describe("eligibleBatches", () => {
  it("only returns batches matching BOTH bootcamp and campus", () => {
    const { options, fallback } = eligibleBatches(batches as any, "bc-blockchain", "c-main");
    expect(options.map((b) => b._id)).toEqual(["b1"]);
    expect(fallback).toBe(false);
  });

  it("never falls back to other bootcamps' batches (production bug)", () => {
    // No Blockchain batch at Main Campus in this list -> empty, not Mobile/FSWD.
    const withoutBlockchain = batches.filter((b) => b._id !== "b1");
    const { options, fallback } = eligibleBatches(withoutBlockchain as any, "bc-blockchain", "c-main");
    expect(options).toEqual([]);
    expect(fallback).toBe(false);
  });

  it("excludes archived/completed and campus-less batches when a campus is selected", () => {
    const { options } = eligibleBatches(batches as any, "bc-blockchain", "");
    expect(options.map((b) => b._id)).toEqual(["b1", "b5", "b6"]);
  });

  it("with no selection returns all planned/active batches", () => {
    const { options } = eligibleBatches(batches as any);
    expect(options.map((b) => b._id)).toEqual(["b1", "b2", "b3", "b5", "b6"]);
  });

  it("returns empty when no batches exist so UI can show create guidance", () => {
    expect(eligibleBatches([], "bc-blockchain", "c-main").options).toEqual([]);
  });

  it("labels include bootcamp and campus names", () => {
    expect(batchLabel(batches[0] as any)).toBe("Main Campus Batch 1 (BC8-1) · Blockchain 8.0 · Main Campus");
  });
});

describe("noBatchGuidance", () => {
  it("names the bootcamp and campus with the next step", () => {
    expect(noBatchGuidance("Blockchain 8.0", "Main Campus")).toBe(
      "No batch exists for Blockchain 8.0 at Main Campus. Create a batch first."
    );
    expect(noBatchGuidance("Blockchain 8.0")).toBe("No batch exists for Blockchain 8.0. Create a batch first.");
    expect(noBatchGuidance()).toBe("No batch exists yet. Create a batch first.");
  });
});
