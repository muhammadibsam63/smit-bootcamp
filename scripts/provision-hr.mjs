import readline from "readline";
import crypto from "crypto";
import mongoose from "mongoose";
import argon2 from "argon2";

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error("MONGODB_URI is required");
  process.exit(1);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, res));

async function main() {
  await mongoose.connect(MONGODB_URI);
  const { default: User } = await import("../src/lib/models/User.mjs").catch(() => ({}));
  // Use direct schema
  const userSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true },
    role: { type: String, default: "hr" },
    permissions: { type: [String], default: [] },
    status: { type: String, default: "active" },
    profile: { type: Object, default: {} },
    mfaEnabled: { type: Boolean, default: false },
  }, { timestamps: true });
  const UserModel = mongoose.models.User || mongoose.model("User", userSchema);

  const email = (process.env.HR_EMAIL || "muhammadibsam63@gmail.com").toLowerCase();
  const existing = await UserModel.findOne({ email });
  if (existing) {
    console.log("HR account already exists:", email);
    rl.close();
    await mongoose.disconnect();
    return;
  }
  const name = (await ask("HR full name: ")) || "HR Administrator";
  const password = await ask("HR password (min 10 chars): ");
  if (password.length < 10) {
    console.error("Password too short");
    process.exit(1);
  }
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  await UserModel.create({ email, passwordHash: hash, name, role: "hr", permissions: [], status: "active" });
  console.log("HR account created:", email);
  rl.close();
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });