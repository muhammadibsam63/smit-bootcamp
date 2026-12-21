/** Identity smoke test: HR creates a pending user, duplicate is rejected, soft delete works, then cleans test data. */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:3000";
const email = `smoke-${Date.now()}@example.com`;
const results = [];
const rec = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? ` — ${d}` : ""}`); };

const login = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "muhammadibsam63@gmail.com", password: process.env.ACCOUNT_PASSWORD }) });
const cookie = (login.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
rec("HR login", login.status === 200 && !!cookie);

const create = await fetch(`${BASE}/api/users`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ name: "Smoke Test", email, role: "student" }) });
const cj = await create.json().catch(() => ({}));
rec("Create account → pending verification, no password issued", create.status === 201 && cj?.data?.status === "pending_verification" && !("tempPassword" in (cj?.data || {})) && !("password" in (cj?.data || {})), `HTTP ${create.status}, emailSent=${cj?.data?.emailSent}`);
rec("Missing Brevo key reported as clear failure state (not faked)", cj?.data?.emailSent === false && !!cj?.data?.emailError, cj?.data?.emailError || "");
const dup = await fetch(`${BASE}/api/users`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ name: "Smoke Test", email, role: "student" }) });
rec("Duplicate email + role rejected", dup.status === 409, `HTTP ${dup.status}`);
const badEmail = await fetch(`${BASE}/api/users`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ name: "Bad", email: "not-an-email", role: "student" }) });
rec("Invalid email rejected", badEmail.status === 400, `HTTP ${badEmail.status}`);
const activateInvalid = await fetch(`${BASE}/api/auth/activate?token=invalid-token`).then((r) => r.json());
rec("Invalid activation token not accepted", activateInvalid?.data?.valid === false);
const verifyInvalid = await fetch(`${BASE}/api/auth/verify-otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid: "000000000000000000000000", otp: "123456" }) });
rec("Unknown OTP verification id rejected", verifyInvalid.status === 400 || verifyInvalid.status === 410, `HTTP ${verifyInvalid.status}`);
const noAuthCreate = await fetch(`${BASE}/api/users`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "X Y", email, role: "student" }) });
rec("Unauthenticated account creation blocked", noAuthCreate.status === 401, `HTTP ${noAuthCreate.status}`);

const list = await fetch(`${BASE}/api/users?q=${encodeURIComponent(email)}`, { headers: { Cookie: cookie } }).then((r) => r.json());
const id = list?.data?.items?.[0]?._id;
if (id) {
  const del = await fetch(`${BASE}/api/users/${id}`, { method: "DELETE", headers: { Cookie: cookie } });
  const dj = await del.json().catch(() => ({}));
  rec("Soft delete keeps records and deactivates account", del.status === 200 && dj?.data?.softDelete === true, `HTTP ${del.status}`);
}

// Clean up the temporary test account and its OTP record so the database stays tidy.
const p = path.resolve(process.cwd(), ".env.local");
const env = {};
if (fs.existsSync(p)) for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) { const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
if (env.MONGODB_URI) {
  await mongoose.connect(env.MONGODB_URI);
  const db = mongoose.connection.db;
  await db.collection("users").deleteMany({ email });
  await db.collection("emailverifications").deleteMany({ email });
  await mongoose.disconnect();
}

console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
