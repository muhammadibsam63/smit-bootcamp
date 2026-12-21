import mongoose from "mongoose";
// Register all models so populate() refs resolve on any cold-started route.
import "./models/index";
import { validateEnv } from "./env";
const MONGODB_URI = process.env.MONGODB_URI;
type Cached = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalAny = global as unknown as { mongooseCache?: Cached };
const cached: Cached = globalAny.mongooseCache ?? { conn: null, promise: null };
globalAny.mongooseCache = cached;
export async function connectDB() {
  validateEnv();
  if (!MONGODB_URI) throw new Error("MONGODB_URI is not set");
  if (cached.conn) return cached.conn;
  if (!cached.promise) cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands: false }).then((m) => m);
  try {
    cached.conn = await cached.promise;
  } catch (e) {
    // Retry once for transient serverless/network failures.
    cached.promise = null;
    try {
      cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands: false }).then((m) => m);
      cached.conn = await cached.promise;
    } catch (e2) {
      cached.promise = null;
      throw e2;
    }
  }
  return cached.conn;
}
export function isDBConfigured() { return Boolean(MONGODB_URI); }