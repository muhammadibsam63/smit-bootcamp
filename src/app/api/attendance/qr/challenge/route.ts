import { fail } from "@/lib/api";

/**
 * Removed: personal QR codes are no longer used. HR displays a dynamic
 * attendance QR session and Student/Mentor/Staff scan it via
 * /api/attendance/session/scan.
 */
export async function GET() {
  return fail("This endpoint was removed. Scan the attendance QR displayed by HR.", 410);
}
export async function POST() {
  return fail("This endpoint was removed. Scan the attendance QR displayed by HR.", 410);
}
