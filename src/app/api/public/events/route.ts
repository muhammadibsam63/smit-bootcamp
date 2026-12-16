import { connectDB } from "@/lib/db";
import { Event } from "@/lib/models/InventoryOperations";
import { ok, handleApiError } from "@/lib/api";

export async function GET() {
  try {
    await connectDB();
    const items = await Event.find({ startsAt: { $gte: new Date() }, audience: "all" }).sort({ startsAt: 1 }).limit(50);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}
