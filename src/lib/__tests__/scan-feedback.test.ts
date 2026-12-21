import { describe, expect, it } from "vitest";
import { mapScanError, mapScanSuccess, SCAN_HEADINGS } from "@/lib/scan-feedback";

describe("mapScanError by API code", () => {
  it.each([
    ["CHECKOUT_TOO_EARLY", "CHECKOUT NOT YET AVAILABLE"],
    ["QR_EXPIRED", "QR EXPIRED"],
    ["SESSION_PAUSED", "SESSION PAUSED"],
    ["NO_SESSION", "SESSION PAUSED"],
    ["INVALID_QR", "INVALID QR"],
    ["NOT_ELIGIBLE", "ACCOUNT NOT ELIGIBLE"],
    ["SCANNER_ROLE_ONLY", "ACCOUNT NOT ELIGIBLE"],
    ["ALREADY_CHECKED_OUT", "ALREADY COMPLETED"],
    ["ALREADY_CHECKED_IN", "ALREADY COMPLETED"],
    ["NETWORK_ERROR", "NETWORK ERROR"],
    ["OFFLINE", "NETWORK ERROR"],
  ])("%s -> %s", (code, heading) => {
    expect(mapScanError(code, "anything").heading).toBe(heading);
  });

  it("code wins over a misleading message and is case-insensitive", () => {
    expect(mapScanError("qr_expired", "You are offline").heading).toBe("QR EXPIRED");
  });

  it("marks retryable outcomes", () => {
    expect(mapScanError("QR_EXPIRED").retryable).toBe(true);
    expect(mapScanError("NETWORK_ERROR").retryable).toBe(true);
    expect(mapScanError("NOT_ELIGIBLE").retryable).toBe(false);
    expect(mapScanError("ALREADY_CHECKED_OUT").retryable).toBe(false);
  });
});

describe("mapScanError by message fallback", () => {
  it.each([
    ["You are offline. Reconnect to the internet, then scan again.", "NETWORK ERROR"],
    ["Failed to fetch", "NETWORK ERROR"],
    ["This attendance session is paused by HR.", "SESSION PAUSED"],
    ["This QR code has expired or was replaced.", "QR EXPIRED"],
    ["Your checkout becomes available after completing 2 hours. 40 minutes remaining.", "CHECKOUT NOT YET AVAILABLE"],
    ["Attendance is already complete for today (checked in and out).", "ALREADY COMPLETED"],
    ["Your batch is not eligible for this attendance session.", "ACCOUNT NOT ELIGIBLE"],
    ["This QR is for a different campus.", "ACCOUNT NOT ELIGIBLE"],
    ["This attendance session has ended. Ask HR to start a new session.", "SESSION PAUSED"],
    ["Invalid or modified QR code. Scan the QR shown by HR.", "INVALID QR"],
  ])("%s -> %s", (message, heading) => {
    expect(mapScanError(null, message).heading).toBe(heading);
    expect(mapScanError("SESSION_SCOPE", message).heading).toBe(heading);
  });

  it("unknown errors fall back to INVALID QR", () => {
    expect(mapScanError(undefined, undefined).heading).toBe("INVALID QR");
    expect(mapScanError("SOMETHING_NEW", "Unexpected problem").heading).toBe("INVALID QR");
  });
});

describe("mapScanSuccess", () => {
  it("maps actions to exact headings", () => {
    expect(mapScanSuccess("check_in").heading).toBe("CHECK-IN SUCCESSFUL");
    expect(mapScanSuccess("check_out").heading).toBe("CHECK-OUT SUCCESSFUL");
    expect(mapScanSuccess("complete").heading).toBe("ALREADY COMPLETED");
  });

  it("every heading is one of the exact approved headings", () => {
    for (const feedback of [
      mapScanSuccess("check_in"),
      mapScanSuccess("check_out"),
      mapScanSuccess("complete"),
      mapScanError("QR_EXPIRED"),
      mapScanError("SESSION_PAUSED"),
      mapScanError("INVALID_QR"),
      mapScanError("NOT_ELIGIBLE"),
      mapScanError("CHECKOUT_TOO_EARLY"),
      mapScanError("NETWORK_ERROR"),
    ]) {
      expect(SCAN_HEADINGS).toContain(feedback.heading);
    }
    expect(SCAN_HEADINGS).toHaveLength(9);
  });
});
