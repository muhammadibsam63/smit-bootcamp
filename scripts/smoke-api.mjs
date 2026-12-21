/**
 * Local API smoke test (read/write checks against a running dev server).
 * Usage: node scripts/smoke-api.mjs
 * Requires the dev server on http://127.0.0.1:3000 and seeded accounts.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:3000";
const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function cookieFor(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const raw = res.headers.getSetCookie?.() || [];
  const cookie = raw.map((c) => c.split(";")[0]).join("; ");
  return { status: res.status, cookie, body: await res.json().catch(() => ({})) };
}

async function api(pathname, { cookie, method = "GET", body } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, headers: res.headers };
}

function envLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const HR_EMAIL = "muhammadibsam63@gmail.com";
const hr = await cookieFor(HR_EMAIL, process.env.ACCOUNT_PASSWORD);
record("HR login", hr.status === 200 && !!hr.cookie, `HTTP ${hr.status}`);
const stu = await cookieFor("student1@smitbootcamp.local", "Student@2026");
record("Student login", stu.status === 200 && !!stu.cookie, `HTTP ${stu.status}`);

// --- Authorization checks ---
const unauthSecurity = await api("/api/security/overview");
record("Unauthenticated security overview blocked", unauthSecurity.status === 401, `HTTP ${unauthSecurity.status}`);
const stuSecurity = await api("/api/security/overview", { cookie: stu.cookie });
record("Student cannot access Security Center", stuSecurity.status === 403, `HTTP ${stuSecurity.status}`);
const stuUsers = await api("/api/users", { cookie: stu.cookie });
record("Student cannot list users", stuUsers.status === 403, `HTTP ${stuUsers.status}`);
const stuManual = await api("/api/attendance/manual", { cookie: stu.cookie, method: "POST", body: { date: "2025-01-05", records: [{ userId: "x", status: "present" }] } });
record("Student cannot mark manual attendance", stuManual.status === 403, `HTTP ${stuManual.status}`);
const stuSecurityEvents = await api("/api/audit-logs", { cookie: stu.cookie });
record("Student cannot read audit logs", stuSecurityEvents.status === 403, `HTTP ${stuSecurityEvents.status}`);

// --- HR reads ---
const users = await api("/api/users?limit=3&sort=name&order=asc", { cookie: hr.cookie });
record("HR user list with filters/sort/pagination", users.status === 200 && Array.isArray(users.json?.data?.items), `HTTP ${users.status}, total ${users.json?.data?.total}`);
const overview = await api("/api/attendance/overview?role=student", { cookie: hr.cookie });
record("Attendance overview KPIs from DB", overview.status === 200 && typeof overview.json?.data?.kpis?.active === "number", `HTTP ${overview.status}, active ${overview.json?.data?.kpis?.active}`);
const security = await api("/api/security/overview", { cookie: hr.cookie });
record("Security Center overview", security.status === 200 && typeof security.json?.data?.summary?.activeSessions === "number", `HTTP ${security.status}`);
const csv = await api("/api/reports/attendance?format=csv", { cookie: hr.cookie });
record("CSV report export", csv.status === 200 && (csv.headers.get("content-type") || "").includes("text/csv"), `HTTP ${csv.status}, ${csv.text.length} bytes`);
const audit = await api("/api/audit-logs?limit=5", { cookie: hr.cookie });
record("Audit logs + hash chain verification", audit.status === 200 && audit.json?.data?.chain?.valid === true, `HTTP ${audit.status}`);

// --- Dynamic QR: challenge -> scan -> replay ---
const challenge = await api("/api/attendance/qr/challenge", { cookie: stu.cookie, method: "POST", body: {} });
record("QR challenge issued (one-time, 45s)", challenge.status === 200 && String(challenge.json?.data?.payload || "").startsWith("smitqr."), `HTTP ${challenge.status}, ttl ${challenge.json?.data?.ttlSeconds}s`);
if (challenge.status === 200) {
  const payload = challenge.json.data.payload;
  const scan = await api("/api/attendance/qr/scan", { cookie: hr.cookie, method: "POST", body: { payload } });
  const scanOk = scan.status === 200 && ["check_in", "check_out"].includes(scan.json?.data?.action);
  const alreadyComplete = scan.status === 409 && /complete/i.test(scan.json?.error || "");
  record("HR QR scan verifies & marks attendance", scanOk || alreadyComplete, scanOk ? `${scan.json.data.user.name} → ${scan.json.data.action} (${scan.json.data.status})` : `HTTP ${scan.status}: ${scan.json?.error}`);
  const replay = await api("/api/attendance/qr/scan", { cookie: hr.cookie, method: "POST", body: { payload } });
  record("QR replay rejected", replay.status === 409 || replay.status === 410, `HTTP ${replay.status}: ${replay.json?.error}`);
}
const tampered = await api("/api/attendance/qr/scan", { cookie: hr.cookie, method: "POST", body: { payload: "smitqr.fake.invalidsignature" } });
record("Modified QR payload rejected", tampered.status === 400, `HTTP ${tampered.status}: ${tampered.json?.error}`);
const stuScan = await api("/api/attendance/qr/scan", { cookie: stu.cookie, method: "POST", body: { payload: "smitqr.fake.invalidsignature" } });
record("Student cannot use HR scanner endpoint", stuScan.status === 403, `HTTP ${stuScan.status}`);

// --- Manual attendance (temporary test date, cleaned up afterwards) ---
const students = await api("/api/users?role=student&limit=1", { cookie: hr.cookie });
const testStudent = students.json?.data?.items?.[0];
const testDate = "2025-01-05";
if (testStudent) {
  const manual = await api("/api/attendance/manual", {
    cookie: hr.cookie, method: "POST",
    body: { date: testDate, records: [{ userId: testStudent._id, status: "late", checkInTime: "17:30", checkOutTime: "21:00", reason: "Automated smoke test" }] },
  });
  record("HR manual attendance (audited)", manual.status === 201 && manual.json?.data?.updated === 1, `HTTP ${manual.status}, updated ${manual.json?.data?.updated}`, manual.json?.error);
  if (manual.status === 201) {
    const manualReport = await api(`/api/reports/attendance?type=manual&from=${testDate}&to=${testDate}&format=json`, { cookie: hr.cookie });
    record("Manual change appears in audit report", manualReport.status === 200 && (manualReport.json?.data?.rows?.length || 0) > 0, `rows ${manualReport.json?.data?.rows?.length}`);
  }
} else {
  record("HR manual attendance (audited)", false, "No student found for test");
}

// Cleanup temporary smoke-test records for the fake date.
const env = envLocal();
if (env.MONGODB_URI) {
  try {
    await mongoose.connect(env.MONGODB_URI);
    const db = mongoose.connection.db;
    const d = new Date(`${testDate}T00:00:00.000Z`);
    const att = await db.collection("attendances").find({ date: d }).toArray();
    const attIds = att.map((a) => a._id);
    await db.collection("attendanceevents").deleteMany({ date: d, reason: "Automated smoke test" });
    await db.collection("attendances").deleteMany({ _id: { $in: attIds }, notes: "Automated smoke test" });
    await mongoose.disconnect();
  } catch (e) {
    console.log("cleanup skipped:", e.message);
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
