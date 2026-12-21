import { describe, expect, it } from "vitest";
import { batchLabel, eligibleBatches } from "../batch-options";

const batches = [
  { _id: "b1", name: "Morning", code: "BC-M", status: "active", bootcampId: { _id: "bc1", name: "Blockchain 8.0" }, campusId: { _id: "c1", name: "Main Campus" } },
  { _id: "b2", name: "Evening", code: "BC-E", status: "planned", bootcampId: "legacy-bc", campusId: "c2" },
  { _id: "b3", name: "Old", code: "OLD", status: "archived", bootcampId: "bc1", campusId: "c1" },
];

describe("eligibleBatches", () => {
  it("matches selected bootcamp and excludes archived", () => {
    const { options, fallback } = eligibleBatches(batches, "bc1", "c1");
    expect(options.map((b) => b._id)).toEqual(["b1"]);
    expect(fallback).toBe(false);
  });
  it("falls back to all real batches when none match the bootcamp record (legacy link)", () => {
    const { options, fallback } = eligibleBatches(batches, "other-bc", "");
    expect(options.map((b) => b._id)).toEqual(["b1", "b2"]);
    expect(fallback).toBe(true);
  });
  it("returns empty when no batches exist so UI can show create guidance", () => {
    expect(eligibleBatches([], "bc1").options).toEqual([]);
  });
  it("labels include bootcamp and campus names", () => {
    expect(batchLabel(batches[0])).toBe("Morning (BC-M) · Blockchain 8.0 · Main Campus");
  });
});
