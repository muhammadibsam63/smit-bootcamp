import mongoose from "mongoose";
const MONGODB_URI = process.env.MONGODB_URI;
type Cached = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalAny = global as unknown as { mongooseCache?: Cached };
const cached: Cached = globalAny.mongooseCache ?? { conn: null, promise: null };
globalAny.mongooseCache = cached;
export async function connectDB() {
  if (!MONGODB_URI) throw new Error("MONGODB_URI is not set");
  if (cached.conn) return cached.conn;
  if (!cached.promise) cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands: false }).then((m) => m);
  try { cached.conn = await cached.promise; } catch (e) { cached.promise = null; throw e; }
  return cached.conn;
}
export function isDBConfigured() { return Boolean(MONGODB_URI); }