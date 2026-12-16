// Demo data seeder for local testing only.
// Usage: node scripts/seed-demo.mjs   (reads MONGODB_URI from .env.local or environment)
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

const oid = () => new mongoose.Types.ObjectId();
const now = new Date();
const day = (offset) => { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + offset); return d; };
const at = (offset, h, m = 0) => { const d = day(offset); d.setUTCHours(h, m, 0, 0); return d; };

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;
  const users = db.collection("users");
  const bootcamps = db.collection("bootcamps");
  const batches = db.collection("batches");
  const enrollments = db.collection("enrollments");
  const attendances = db.collection("attendances");
  const assignments = db.collection("assignments");
  const announcements = db.collection("announcements");
  const events = db.collection("events");
  const sponsors = db.collection("sponsors");
  const applications = db.collection("applications");
  const projects = db.collection("projects");
  const results = db.collection("results");

  if (await bootcamps.findOne({ slug: "full-stack-web-development" })) {
    console.log("Demo data already exists. Nothing to do.");
    await mongoose.disconnect();
    return;
  }

  const hash = (pwd) => argon2.hash(pwd, { type: argon2.argon2id });
  const SHARED_EMAIL = "muhammadibsam63@gmail.com";

  // Mentor + staff share the HR email and each signs in with their own password.
  const mentorId = oid();
  const staffId = oid();
  const mentorPwd = await hash("mentor6447");
  const staffPwd = await hash("saff6447");
  await users.insertMany([
    { _id: mentorId, name: "Ayesha Khan", email: SHARED_EMAIL, passwordHash: mentorPwd, role: "mentor", permissions: [], status: "active", profile: { designation: "Senior Full Stack Mentor", department: "Engineering", bio: "Guides learners through modern web development and real projects." }, mfaEnabled: false, createdAt: now, updatedAt: now },
    { _id: staffId, name: "Bilal Ahmed", email: SHARED_EMAIL, passwordHash: staffPwd, role: "staff", permissions: ["admissions.manage", "academic.manage", "attendance.manage"], status: "active", profile: { designation: "Admissions Officer", department: "Operations" }, mfaEnabled: false, createdAt: now, updatedAt: now },
  ]);

  // Students
  const studentPwd = await hash("Student@2026");
  const studentNames = ["Hamza Ali", "Sara Iqbal", "Usman Tariq", "Fatima Noor", "Zainab Raza"];
  const studentIds = studentNames.map(() => oid());
  await users.insertMany(studentNames.map((name, i) => ({
    _id: studentIds[i], name, email: `student${i + 1}@smitbootcamp.local`, passwordHash: studentPwd, role: "student", permissions: [], status: "active", profile: {}, mfaEnabled: false, createdAt: now, updatedAt: now,
  })));

  // Bootcamps
  const bc1 = oid(), bc2 = oid(), bc3 = oid(), bc4 = oid();
  await bootcamps.insertMany([
    { _id: bc1, name: "Full Stack Web Development", slug: "full-stack-web-development", description: "Build modern web applications with HTML, CSS, JavaScript, React, Node.js and MongoDB. Work on real projects and graduate with a portfolio.", durationWeeks: 12, status: "published", createdAt: now, updatedAt: now },
    { _id: bc2, name: "Mobile App Development", slug: "mobile-app-development", description: "Design and build cross-platform mobile apps with React Native, from UI to API integration and app release.", durationWeeks: 10, status: "published", createdAt: now, updatedAt: now },
    { _id: bc3, name: "Data Science & AI", slug: "data-science-ai", description: "Learn Python, data analysis, machine learning basics and how to turn data into practical insights.", durationWeeks: 12, status: "published", createdAt: now, updatedAt: now },
    { _id: bc4, name: "Graphic Design", slug: "graphic-design", description: "Learn visual design, typography, branding and design tools through hands-on projects.", durationWeeks: 8, status: "draft", createdAt: now, updatedAt: now },
  ]);

  // Batches
  const batch1 = oid(), batch2 = oid();
  await batches.insertMany([
    { _id: batch1, bootcampId: bc1, name: "FSWD 2026 — Batch A", code: "FSWD-2026-A", startDate: day(-20), endDate: day(64), mentorIds: [mentorId], status: "active", capacity: 30, createdAt: now, updatedAt: now },
    { _id: batch2, bootcampId: bc2, name: "Mobile 2026 — Batch A", code: "MOB-2026-A", startDate: day(-5), endDate: day(65), mentorIds: [mentorId], status: "active", capacity: 25, createdAt: now, updatedAt: now },
  ]);

  // Enrollments
  await enrollments.insertMany(studentIds.map((sid) => ({ _id: oid(), studentId: sid, batchId: batch1, status: "active", enrolledAt: day(-18), createdAt: day(-18), updatedAt: day(-18) })));

  // Attendance for the last 6 days (skip today so check-in can be tested)
  const att = [];
  const statuses = ["present", "present", "present", "late", "absent", "present"];
  for (let d = 6; d >= 1; d--) {
    studentIds.forEach((sid, si) => {
      const status = statuses[(d + si) % statuses.length];
      const rec = { _id: oid(), batchId: batch1, studentId: sid, date: day(-d), status, method: "self", createdAt: day(-d), updatedAt: day(-d) };
      if (status !== "absent") { rec.checkInAt = at(-d, 9, (si * 3) % 20); rec.checkOutAt = at(-d, 17, (si * 5) % 30); }
      att.push(rec);
    });
  }
  await attendances.insertMany(att);

  // Assignments + results
  const a1 = oid(), a2 = oid(), a3 = oid();
  await assignments.insertMany([
    { _id: a1, batchId: batch1, title: "Build a Responsive Landing Page", description: "Create a responsive landing page using HTML and CSS. Submit your repository link.", dueDate: day(3), maxScore: 100, createdBy: mentorId, status: "published", createdAt: day(-7), updatedAt: day(-7) },
    { _id: a2, batchId: batch1, title: "JavaScript Todo App", description: "Build a todo application with vanilla JavaScript. Include add, complete and delete actions.", dueDate: day(10), maxScore: 100, createdBy: mentorId, status: "published", createdAt: day(-3), updatedAt: day(-3) },
    { _id: a3, batchId: batch1, title: "REST API with Express", description: "Create a REST API with Express and MongoDB for a simple library system.", dueDate: day(18), maxScore: 100, createdBy: mentorId, status: "draft", createdAt: day(-1), updatedAt: day(-1) },
  ]);
  await results.insertMany(studentIds.map((sid, i) => ({ _id: oid(), studentId: sid, batchId: batch1, assignmentId: a1, score: 78 + i * 4, maxScore: 100, type: "assignment", gradedBy: mentorId, createdAt: day(-2), updatedAt: day(-2) })));

  // Announcements
  await announcements.insertMany([
    { _id: oid(), title: "Welcome to FSWD 2026 — Batch A", body: "Classes start at 9:00 AM. Please check in daily from your student portal before class begins.", audience: "all", publishedAt: day(-18), createdBy: staffId, createdAt: day(-18), updatedAt: day(-18) },
    { _id: oid(), title: "Assignment 2 is now open", body: "JavaScript Todo App is now available in your Assignments page. The deadline is next week.", audience: "students", publishedAt: day(-3), createdBy: mentorId, createdAt: day(-3), updatedAt: day(-3) },
  ]);

  // Events + sponsors
  await events.insertMany([
    { _id: oid(), title: "Career Talk: Getting Your First Tech Job", description: "A session on portfolios, interviews and starting your career in tech.", startsAt: day(7), endsAt: day(7), location: "Main Auditorium", audience: "all", createdBy: staffId, createdAt: now, updatedAt: now },
    { _id: oid(), title: "Project Demo Day", description: "Students present their final projects to mentors and guests.", startsAt: day(21), location: "Main Auditorium", audience: "all", createdBy: staffId, createdAt: now, updatedAt: now },
  ]);
  await sponsors.insertMany([
    { _id: oid(), name: "Tech Partners Network", tier: "Gold", createdAt: now, updatedAt: now },
    { _id: oid(), name: "Local Business Association", tier: "Community", createdAt: now, updatedAt: now },
  ]);

  // Applications
  const appStatuses = ["submitted", "under_review", "shortlisted", "accepted"];
  const appNames = ["Ali Raza", "Maryam Shah", "Hassan Javed", "Areeba Malik"];
  await applications.insertMany(appNames.map((name, i) => ({
    _id: oid(), reference: "APP-DEMO" + (i + 1), applicantName: name, applicantEmail: `applicant${i + 1}@example.com`, applicantPhone: "+92 300 000000" + i,
    bootcampId: i % 2 === 0 ? bc1 : bc2, status: appStatuses[i], submittedAt: day(-i - 1),
    history: [{ status: "submitted", at: day(-i - 1), note: "Application submitted" }, ...(i > 0 ? [{ status: appStatuses[i], at: day(-i), note: "Status updated" }] : [])],
    createdAt: day(-i - 1), updatedAt: day(-i),
  })));

  // Completed projects
  await projects.insertMany([
    { _id: oid(), studentId: studentIds[0], batchId: batch1, title: "Campus Event Finder", description: "A web app that helps students find and register for campus events.", status: "completed", score: 92, milestones: [], createdAt: day(-4), updatedAt: day(-4) },
    { _id: oid(), studentId: studentIds[1], batchId: batch1, title: "Personal Expense Tracker", description: "A responsive app to track daily expenses with charts and monthly summaries.", status: "completed", score: 88, milestones: [], createdAt: day(-3), updatedAt: day(-3) },
  ]);

  console.log("Demo data created.");
  console.log(`HR / Mentor / Staff email: ${SHARED_EMAIL}`);
  console.log("  HR password:     ibsam6447");
  console.log("  Mentor password: mentor6447");
  console.log("  Staff password:  saff6447");
  console.log("Student: student1@smitbootcamp.local / Student@2026 (also student2..student5)");
  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
