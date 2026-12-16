import { connectDB } from "@/lib/db";
import { Sponsor } from "@/lib/models/InventoryOperations";
import { ok, handleApiError } from "@/lib/api";

export async function GET() {
  try {
    await connectDB();
    const items = await Sponsor.find().sort({ name: 1 }).limit(50);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}
