/**
 * One-time migration to the single-program architecture (Blockchain 8.0).
 * - Backs up every document it removes into `migration_backups`.
 * - Removes seeded demo data (non-HR demo accounts, old bootcamps, demo batches/academics).
 * - Keeps the real HR account, audit logs, security events and settings.
 * - Creates/updates the canonical Blockchain 8.0 bootcamp record.
 * Usage: node scripts/migrate-blockchain8.mjs
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const env = {};
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const uri = process.env.MONGODB_URI || env.MONGODB_URI;
if (!uri) { console.error("MONGODB_URI is missing"); process.exit(1); }

await mongoose.connect(uri);
const db = mongoose.connection.db;
const backup = db.collection("migration_backups");
const stamp = new Date().toISOString();
let backedUp = 0;
let removed = 0;

async function backupAndClear(collection) {
  const exists = (await db.listCollections({ name: collection }).toArray()).length > 0;
  if (!exists) return;
  const docs = await db.collection(collection).find({}).toArray();
  if (docs.length === 0) return;
  await backup.insertMany(docs.map((doc) => ({ migration: "blockchain-8-v1", collection, backedUpAt: stamp, doc })));
  backedUp += docs.length;
  const res = await db.collection(collection).deleteMany({});
  removed += res.deletedCount || 0;
}

const HR_EMAIL = "muhammadibsam63@gmail.com";

// 1. Back up and clear demo academic / operational data linked to the old multi-bootcamp seed.
const demoCollections = [
  "batches", "enrollments", "attendances", "attendanceevents", "attendancecorrections", "qrchallenges",
  "assignments", "submissions", "quizzes", "quizattempts", "results", "projects", "certificates",
  "events", "announcements", "notifications", "messages", "sponsors", "employers", "internships",
  "applications", "documents", "interviews", "entrytests", "stipends", "scholarships", "expenses",
  "inventoryitems", "equipmentallocations", "inventoryallocations", "classrooms", "courses",
  "supporttickets", "cmspages", "media", "websitecontents", "curriculummodules", "certificatetemplates",
  "passwordresets", "emailverifications", "invitations", "emaildeliveries",
];
for (const c of demoCollections) await backupAndClear(c);

// 2. Remove non-HR seeded accounts and their sessions. The real HR account is preserved.
const nonHr = await db.collection("users").find({ role: { $ne: "hr" } }).toArray();
if (nonHr.length) {
  await backup.insertMany(nonHr.map((doc) => ({ migration: "blockchain-8-v1", collection: "users", backedUpAt: stamp, doc })));
  backedUp += nonHr.length;
  const del = await db.collection("users").deleteMany({ role: { $ne: "hr" }, email: { $ne: HR_EMAIL } });
  removed += del.deletedCount || 0;
  await db.collection("sessions").deleteMany({ userId: { $nin: (await db.collection("users").find({}, { projection: { _id: 1 } }).toArray()).map((u) => u._id) } });
}

// 3. Remove old demo bootcamps (backed up) and upsert the single canonical Blockchain 8.0 program.
const oldBootcamps = await db.collection("bootcamps").find({ slug: { $ne: "blockchain-8-0" } }).toArray();
if (oldBootcamps.length) {
  await backup.insertMany(oldBootcamps.map((doc) => ({ migration: "blockchain-8-v1", collection: "bootcamps", backedUpAt: stamp, doc })));
  backedUp += oldBootcamps.length;
  const del = await db.collection("bootcamps").deleteMany({ slug: { $ne: "blockchain-8-0" } });
  removed += del.deletedCount || 0;
}

const canonical = {
  name: "Blockchain 8.0",
  slug: "blockchain-8-0",
  tagline: "Learn · Build · Innovate",
  description:
    "Blockchain 8.0 is a practical program that takes learners from blockchain fundamentals to building, testing and deploying secure decentralized applications.",
  durationWeeks: 12,
  status: "published",
  topics: [
    "Blockchain fundamentals",
    "Cryptography and wallets",
    "Ethereum and EVM",
    "Solidity smart contracts",
    "Decentralized applications",
    "Smart contract security",
    "Testing and deployment",
    "Final capstone project",
  ],
  technologies: ["Solidity", "Ethereum", "Hardhat", "Foundry", "Ethers.js", "Next.js", "IPFS", "Git"],
  eligibility: "Open to learners who complete the SMIT admission process for Blockchain 8.0.",
};
await db.collection("bootcamps").updateOne(
  { slug: "blockchain-8-0" },
  { $set: canonical, $setOnInsert: { createdAt: new Date(), updatedAt: new Date() } },
  { upsert: true }
);

// 4. Attendance policy defaults: 05:00 PM - 11:00 PM, minimum 2 hours.
await db.collection("attendancesettings").updateOne(
  { key: "default" },
  { $set: { minWorkedMinutes: 120, timezone: "Asia/Karachi" }, $setOnInsert: { key: "default", shiftStart: "17:00", shiftEnd: "23:00", graceMinutes: 15, geofenceEnabled: false, createdAt: new Date(), updatedAt: new Date() } },
  { upsert: true }
);

console.log(`Migration complete. Backed up ${backedUp} documents into migration_backups. Removed ${removed} demo documents.`);
console.log("Bootcamps now:", await db.collection("bootcamps").find({}, { projection: { name: 1, slug: 1, status: 1 } }).toArray());
console.log("Users now:", await db.collection("users").find({}, { projection: { name: 1, email: 1, role: 1, status: 1 } }).toArray());
await mongoose.disconnect();
