/**
 * Pure scanner-feedback mapping for the role (Student/Mentor/Staff) QR
 * scanner. The API returns a stable error `code` plus a human message;
 * the UI shows one of the exact headings below so every outcome reads
 * the same on every device. No personal QR is involved: roles scan the
 * live QR shown by HR.
 */

export const SCAN_HEADINGS = [
  "CHECK-IN SUCCESSFUL",
  "CHECK-OUT SUCCESSFUL",
  "CHECKOUT NOT YET AVAILABLE",
  "QR EXPIRED",
  "SESSION PAUSED",
  "INVALID QR",
  "ACCOUNT NOT ELIGIBLE",
  "ALREADY COMPLETED",
  "NETWORK ERROR",
] as const;

export type ScanHeading = (typeof SCAN_HEADINGS)[number];

export interface ScanFeedback {
  heading: ScanHeading;
  tone: "success" | "warning" | "error" | "info";
  /** True when scanning again (same live HR QR) can succeed. */
  retryable: boolean;
}

const CODE_MAP: Record<string, ScanFeedback> = {
  CHECKOUT_TOO_EARLY: { heading: "CHECKOUT NOT YET AVAILABLE", tone: "warning", retryable: true },
  QR_EXPIRED: { heading: "QR EXPIRED", tone: "warning", retryable: true },
  SESSION_PAUSED: { heading: "SESSION PAUSED", tone: "warning", retryable: true },
  NO_SESSION: { heading: "SESSION PAUSED", tone: "warning", retryable: true },
  INVALID_QR: { heading: "INVALID QR", tone: "error", retryable: true },
  NOT_ELIGIBLE: { heading: "ACCOUNT NOT ELIGIBLE", tone: "error", retryable: false },
  SCANNER_ROLE_ONLY: { heading: "ACCOUNT NOT ELIGIBLE", tone: "error", retryable: false },
  HR_ONLY_SESSION: { heading: "ACCOUNT NOT ELIGIBLE", tone: "error", retryable: false },
  USER_NOT_FOUND: { heading: "ACCOUNT NOT ELIGIBLE", tone: "error", retryable: false },
  ALREADY_COMPLETED: { heading: "ALREADY COMPLETED", tone: "info", retryable: false },
  ALREADY_CHECKED_OUT: { heading: "ALREADY COMPLETED", tone: "info", retryable: false },
  ALREADY_CHECKED_IN: { heading: "ALREADY COMPLETED", tone: "info", retryable: false },
  NETWORK_ERROR: { heading: "NETWORK ERROR", tone: "error", retryable: true },
  OFFLINE: { heading: "NETWORK ERROR", tone: "error", retryable: true },
};

/**
 * Map an API scan error (code first, message as fallback) to the exact
 * feedback heading the scanner shows. Unknown failures fall back to
 * INVALID QR, except connectivity failures which are NETWORK ERROR.
 */
export function mapScanError(code?: string | null, message?: string | null): ScanFeedback {
  const normalizedCode = (code || "").trim().toUpperCase();
  if (normalizedCode && CODE_MAP[normalizedCode]) return CODE_MAP[normalizedCode];

  const text = (message || "").toLowerCase();
  if (/offline|network|failed to fetch|fetch failed|connection|timed? ?out|internet/.test(text))
    return CODE_MAP.NETWORK_ERROR;
  if (/paused/.test(text)) return CODE_MAP.SESSION_PAUSED;
  if (/expired|replaced|no longer valid/.test(text)) return CODE_MAP.QR_EXPIRED;
  if (/checkout becomes available|check-?out.*(not yet|too early|remaining)|too early/.test(text))
    return CODE_MAP.CHECKOUT_TOO_EARLY;
  if (/already (checked|complete)|attendance is complete|complete for today/.test(text))
    return CODE_MAP.ALREADY_COMPLETED;
  if (
    /not eligible|different campus|not.*assigned|no active enrollment|role is not|only students|only hr|account.*not found/.test(
      text
    )
  )
    return CODE_MAP.NOT_ELIGIBLE;
  if (/session (has ended|time window|has not started)|not started yet/.test(text))
    return CODE_MAP.SESSION_PAUSED;
  // SESSION_SCOPE and anything else unrecognised: the QR could not be used.
  return CODE_MAP.INVALID_QR;
}

/** Heading for a successful scan response action. */
export function mapScanSuccess(action?: string | null): ScanFeedback {
  if (action === "check_in") return { heading: "CHECK-IN SUCCESSFUL", tone: "success", retryable: false };
  if (action === "check_out") return { heading: "CHECK-OUT SUCCESSFUL", tone: "success", retryable: false };
  return { heading: "ALREADY COMPLETED", tone: "info", retryable: false };
}
