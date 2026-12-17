# SMIT BOOTCAMP — Enterprise Operations Guide

## 1. Technology
- Next.js App Router + TypeScript strict mode + React
- Tailwind CSS with design tokens in `src/app/globals.css`
- MongoDB Atlas + Mongoose (`src/lib/models/*`)
- Zod input validation, Argon2id password hashing, JWT + DB-backed sessions
- Brevo transactional email (`src/lib/email.ts`)
- Cloudinary uploads when `CLOUDINARY_URL` is set, local `public/uploads` otherwise
- Recharts analytics, jsQR camera scanning, Vitest unit tests

## 2. Required environment variables
| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `SESSION_SECRET` | 32+ char secret for session JWT, OTP HMAC, QR HMAC |
| `NEXT_PUBLIC_APP_URL` | Public base URL used in email links (e.g. `https://smit-bootcamp.vercel.app`) |
| `BREVO_API_KEY` | Brevo **HTTP API** key (starts with `xkeysib-`). Server-only. One of the two Brevo transports; **required unless SMTP relay below is set** |
| `BREVO_SMTP_KEY` + `BREVO_SMTP_LOGIN` | Brevo **SMTP relay** alternative: SMTP key (starts with `xsmtpsib-`) and the SMTP login shown in Brevo under SMTP & API > SMTP (may be a `@smtp-brevo.com` address, not necessarily the account Gmail). Server-only |
| `EMAIL_FROM` | Brevo-verified sender, e.g. `SMIT BOOTCAMP <no-reply@yourdomain.com>` |
| `CLOUDINARY_URL` | Optional; enables Cloudinary uploads on serverless hosting |
| `HR_SETUP_TOKEN` | One-time bootstrap token for `/api/setup/hr` |

Email delivery is never faked and goes through Brevo: the transactional HTTP API (`POST https://api.brevo.com/v3/smtp/email`) when a valid `xkeysib-` `BREVO_API_KEY` is set, otherwise the Brevo SMTP relay (`smtp-relay.brevo.com:587`, STARTTLS) when `BREVO_SMTP_KEY` + `BREVO_SMTP_LOGIN` are set. If neither transport is configured or Brevo rejects the message, the API returns a clear failure state, the account stays `pending_verification`, and a `failed` row is written in `emaildeliveries`. `EMAIL_FROM` must be a sender verified in Brevo (verified sender address or authenticated domain with DNS records) before real mailboxes receive email. Generate keys in Brevo under SMTP & API (API Keys tab for `xkeysib-`, SMTP tab for `xsmtpsib-` + login).

## 3. Identity lifecycle
`pending_verification → verified → invited → active → suspended → deactivated`

- HR creates the account (`/api/users`). No password is created or shown.
- A 6-digit OTP (HMAC-hashed, 5 minute expiry, max 5 attempts, 60 second resend cooldown) is emailed.
- The user opens `/activate?vid=…`, enters the OTP. `/api/auth/verify-otp` consumes it atomically and emails a single-use activation link (hashed, 24 hour expiry).
- The user opens `/activate?token=…`, creates a password (min 12 chars, letter + number, blocklist, name/email checks). `/api/auth/activate` consumes the invitation atomically, activates the account, creates the student enrollment and notifies HR.
- Only HR can create, edit, suspend, deactivate or soft-delete accounts. The last active HR administrator cannot be suspended, demoted or deleted.
- Soft delete keeps attendance, academic records and audit references.

## 4. Attendance
- One record per user per day (`attendance_user_date_unique` unique index).
- Server time is authoritative; stored in UTC, displayed in Asia/Karachi. Overnight shifts are supported by the rule engine (`src/lib/attendance-rules.ts`).
- Statuses: present, absent, late, leave, half_day, pending, holiday, excused.
- Every change writes an append-only `AttendanceEvent` (previous + next + actor + reason + source).
- Manual attendance (`/hr/attendance` → Manual Attendance) supports search, select all, bulk status, times and reasons. Confirmation is required before saving.
- Corrections preserve the original record and notify the requester.

## 5. Dynamic QR security
- User presses **Show My QR** → `/api/attendance/qr/challenge` creates a random challenge, valid 45 seconds, revoking older active challenges.
- QR payload = `smitqr.<random challenge>.<HMAC-SHA256>`; no name, email, password, database id or reusable token.
- HR scans in `/hr/attendance` → QR Scanner (camera is requested only after pressing Start Scanner).
- `/api/attendance/qr/scan` verifies HMAC, expiry, account status, then atomically consumes the challenge. Two simultaneous scanners cannot both succeed.
- A scan never proves physical presence completely (screenshots or relay are still possible). Use it together with HR-controlled scanner sessions, 45 second expiry and optional campus geofencing.

## 6. Permissions
Central service: `src/lib/auth/permissions.ts` (deny-by-default for every non-HR account).
Explicit keys include `users.read/create/update/suspend/delete`, `attendance.read/mark/correct/approve/policy/qr.scan`, `reports.view/export`, `bootcamps.manage`, `audit.view`, `security.view`.
Legacy permission names are mapped to the new keys. New accounts created by HR receive only the permissions HR ticks.

## 7. Audit logs
`src/lib/audit.ts` writes append-only records with `seq`, `prevHash` and `hash` (SHA-256 chain). `/hr/audit` and `/api/security/overview` verify chain integrity. Secrets, OTPs, session tokens and raw QR payloads are never logged.

## 8. Reports
- `/hr/reports` + `/api/reports/attendance` (permission `reports.view`; CSV needs `reports.export`).
- Types: all/daily/weekly/monthly/batch/bootcamp/staff/mentor/late/leave/corrections/manual.
- CSV export is audited (`report.exported`). PDF: use the Print / PDF button (browser Save as PDF) — no server-side PDF generator is bundled.

## 9. Backup & recovery (operational)
1. Enable Atlas automated backups (daily snapshots, 7–30 day retention depending on tier).
2. Restrict Atlas network access to the deployment and allow only a least-privilege database user.
3. Restore test (monthly): restore a snapshot to a temporary cluster, point a staging `MONGODB_URI` to it and run smoke checks (login, users list, attendance overview).
4. Disaster steps: create a new Atlas cluster from the latest snapshot, update `MONGODB_URI` in hosting env vars, redeploy, verify `/login`, `/hr`, `/hr/attendance`.
5. HR account recovery: never use a universal password or backdoor. Another active HR admin sends a password reset link from Users → profile → Reset password. If only one HR exists and its password is lost, use the server-side `scripts/set-accounts.mjs` / `scripts/provision-hr.mjs` with access to the server environment.

## 10. Testing
- Unit tests: `npm test` (Vitest, 24 tests for rules, passwords, permissions, tokens/QR).
- Typecheck: `npx tsc --noEmit`
- Lint: `npx eslint src`
- Build: `npm run build -- --webpack`
- Playwright E2E requires `npx playwright install chromium` and a running server; it is not auto-installed in this environment.

## 11. Browser requirements for QR scanner
- Camera access requires HTTPS (or `http://localhost`).
- Recent Chrome, Edge, Safari or Firefox with `navigator.mediaDevices.getUserMedia`.
- Camera permission is requested only after clicking **Start Scanner**.
- If the camera is unavailable, the scanner panel offers a manual payload verification box that runs the same server checks.

## 12. Known external configuration still required
- `BREVO_API_KEY` (xkeysib- HTTP API key) **or** `BREVO_SMTP_KEY` + `BREVO_SMTP_LOGIN` (SMTP relay), plus a Brevo-verified `EMAIL_FROM` sender, for real email delivery on production/local.
- `CLOUDINARY_URL` for uploads on Vercel (serverless filesystem is read-only).
- Playwright browser binaries for E2E tests.
