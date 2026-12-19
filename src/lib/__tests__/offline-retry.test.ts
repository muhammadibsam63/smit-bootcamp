import { describe, expect, it } from "vitest";
import { isOfflineError, nextRetryDelayMs, shouldRetryLoad } from "@/lib/offline-retry";

describe("offline retry policy", () => {
  it("backs off between retries", () => {
    expect(nextRetryDelayMs(1)).toBe(2000);
    expect(nextRetryDelayMs(2)).toBe(5000);
    expect(nextRetryDelayMs(3)).toBe(10000);
    expect(nextRetryDelayMs(9)).toBe(10000);
  });
  it("never retries while offline or hidden, and caps attempts", () => {
    expect(shouldRetryLoad(0, true, true)).toBe(true);
    expect(shouldRetryLoad(0, false, true)).toBe(false);
    expect(shouldRetryLoad(0, true, false)).toBe(false);
    expect(shouldRetryLoad(3, true, true)).toBe(false);
  });
  it("recognises offline failures", () => {
    expect(isOfflineError(new Error("Failed to fetch"), true)).toBe(true);
    expect(isOfflineError(new Error("boom"), false)).toBe(true);
    expect(isOfflineError(new Error("boom"), true)).toBe(false);
  });
});
