// Sets the HR, Mentor and Staff login accounts on the shared email.
// Usage: node scripts/set-accounts.mjs
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import argon2 from "argon2";

function loadEnv() {
  if (process.env.MONGODB_URI) return;
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

loadEnv();
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) { console.error("MONGODB_URI is required"); process.exit(1); }

const SHARED_EMAIL = "muhammadibsam63@gmail.com";
const ACCOUNTS = [
  { role: "hr", name: "Muhammad Ibsam", password: process.env.ACCOUNT_PASSWORD, permissions: [], profile: { designation: "Head of Operations", department: "Management" } },
  { role: "mentor", name: "Ayesha Khan", password: process.env.ACCOUNT_PASSWORD, permissions: [], profile: { designation: "Senior Full Stack Mentor", department: "Engineering", bio: "Guides learners through modern web development and real projects." } },
  { role: "staff", name: "Bilal Ahmed", password: process.env.ACCOUNT_PASSWORD, permissions: ["admissions.manage", "academic.manage", "attendance.manage"], profile: { designation: "Admissions Officer", department: "Operations" } },
];

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;
  const users = db.collection("users");

  // One email can belong to more than one role, so the email field is not unique.
  try { await users.dropIndex("email_1"); console.log("Dropped unique email index."); } catch { /* already gone */ }

  const now = new Date();
  for (const acc of ACCOUNTS) {
    const passwordHash = await argon2.hash(acc.password, { type: argon2.argon2id });
    // Prefer an existing account of this role that still uses an old demo/local email.
    let existing = await users.findOne({ role: acc.role, email: { $ne: SHARED_EMAIL } });
    if (!existing) existing = await users.findOne({ role: acc.role, email: SHARED_EMAIL });
    if (existing) {
      await users.updateOne({ _id: existing._id }, {
        $set: { email: SHARED_EMAIL, passwordHash, status: "active", mfaEnabled: false, permissions: acc.permissions, role: acc.role, updatedAt: now,
          profile: { ...(existing.profile || {}), ...acc.profile } },
      });
      console.log(`Updated ${acc.role}: ${existing.name} <${SHARED_EMAIL}>`);
    } else {
      await users.insertOne({ name: acc.name, email: SHARED_EMAIL, passwordHash, role: acc.role, permissions: acc.permissions, status: "active", profile: acc.profile, mfaEnabled: false, createdAt: now, updatedAt: now });
      console.log(`Created ${acc.role}: ${acc.name} <${SHARED_EMAIL}>`);
    }
  }
  // Remove any leftover duplicate of the shared email on the same role.
  for (const acc of ACCOUNTS) {
    const dups = await users.find({ role: acc.role, email: SHARED_EMAIL }).sort({ updatedAt: 1 }).toArray();
    for (const d of dups.slice(1)) { await users.deleteOne({ _id: d._id }); console.log(`Removed duplicate ${acc.role} account ${d.name}`); }
  }
  console.log("Done. Accounts:");
  for (const a of ACCOUNTS) console.log(`  ${a.role.toUpperCase().padEnd(6)} ${SHARED_EMAIL} / ${a.password}`);
  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
