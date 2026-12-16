import { NextResponse } from "next/server";
export function ok(data: unknown, status = 200) { return NextResponse.json({ success: true, data }, { status }); }
export function fail(message: string, status = 400) { return NextResponse.json({ success: false, error: message }, { status }); }
export function handleApiError(err: unknown) {
  const msg = err instanceof Error ? err.message : "Unknown error";
  if (msg === "UNAUTHENTICATED") return fail("Authentication required", 401);
  if (msg === "FORBIDDEN") return fail("Forbidden", 403);
  console.error(err);
  return fail("Internal server error", 500);
}