/** Retry policy for dashboard loads: back off, and never hammer while offline. */
export const MAX_LOAD_RETRIES = 3;

export function nextRetryDelayMs(attempt: number): number {
  // attempt is 1-based: 2s, 5s, 10s, then capped.
  const delays = [2000, 5000, 10000];
  return delays[Math.min(Math.max(attempt, 1), delays.length) - 1];
}

export function shouldRetryLoad(attempt: number, online: boolean, visible: boolean): boolean {
  return online && visible && attempt < MAX_LOAD_RETRIES;
}

export function isOfflineError(error: unknown, online: boolean): boolean {
  if (!online) return true;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch|network|internet_disconnected|load failed/i.test(msg);
}
