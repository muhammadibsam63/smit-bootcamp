# SMIT BOOTCAMP — Product Requirements Document

## 1. Product overview
SMIT BOOTCAMP is a secure, production-ready platform for exactly one program: **Blockchain 8.0** (Learn · Build · Innovate). It manages HR, Staff, Mentor and Student roles, real MongoDB data, real email OTP invitations, QR attendance, quizzes, certificates and public website content.

- Single bootcamp only. No bootcamp switcher, no extra bootcamps, no fake production data.
- Roles: HR, Staff, Mentor, Student only. No Super Admin. HR creates all accounts; there is no public signup.

## 2. Users and roles
| Role | Main capabilities |
| --- | --- |
| HR | Create and manage all accounts, batches, attendance policy, quizzes, certificates, reports, audit, security |
| Staff | Mark attendance, manage assigned students and batches, view reports |
| Mentor | View assigned students and batches, review work, manage attendance |
| Student | Verify email, set password, check in/out, view attendance, quizzes, certificates, projects |

## 3. Key features

### 3.1 Identity and accounts
- HR creates accounts with name, email, role, bootcamp, batch and campus.
- The user verifies email by a 6-digit OTP (5 minute expiry, max 5 attempts, 60 second resend cooldown).
- The user sets their own password through a single-use activation link (24 hour expiry, min 12 chars).
- Passwords are never emailed or shown by HR.
- Only HR can create, edit, suspend, deactivate or soft-delete accounts. The last active HR cannot be removed.

### 3.2 Attendance
- One record per user per day, with check-in and check-out times.
- Server time is authoritative (Asia/Karachi). Overnight shifts are supported.
- Shift defaults to 05:00 PM – 11:00 PM. Grace period and minimum worked minutes for checkout are configurable by HR.
- Two ways to mark attendance:
  1. HR shows a dynamic QR code. Students scan it with their phone camera.
  2. The user uses Check In / Check Out buttons (with optional campus GPS).
- A backup personal QR can be shown to HR.
- Manual attendance and correction requests are supported with audit history.

### 3.3 Dynamic QR attendance
- HR opens the Attendance QR tab and a fresh QR code is shown.
- The QR encodes a short-lived URL (about 10 minutes) to the student scan page. No personal data is encoded.
- Students scan with the phone camera; the portal marks check-in or check-out automatically.
- The code refreshes automatically when it expires. Old screenshots do not work.

### 3.4 Quizzes
- HR creates quizzes with MCQ and short questions.
- Server-side scoring. Answer keys are never sent to students.
- Results are visible only after HR publishes them.

### 3.5 Certificates
- Eligibility: active or completed enrollment, at least one attendance record, 75% attendance, or HR override with reason.
- Revocation requires a reason.
- Public verification returns only approved fields.

### 3.6 Reports and audit
- Attendance reports by day, range, batch and role. CSV export is audited.
- Append-only audit log with hash chaining. Chain integrity is verified in the security view.

## 4. Non-functional requirements
- Security: deny-by-default permissions, Argon2id password hashing, JWT + DB-backed sessions, HMAC-signed QR codes, rate limiting, audit logging.
- Real email only; no faked success. Delivery failures are recorded and returned to the caller.
- Server-side uploads (Cloudinary) with MIME and magic-byte validation, 5 MB limit.
- No secrets in frontend or commits. All secrets come from environment variables.

## 5. External configuration required
- `BREVO_API_KEY` (xkeysib- HTTP API key) or `BREVO_SMTP_KEY` + `BREVO_SMTP_LOGIN` (Brevo SMTP relay), and a Brevo-verified `EMAIL_FROM` sender, for real email delivery.
- `CLOUDINARY_URL` (or cloud name/key/secret) for uploads on serverless hosting.
- MongoDB Atlas connection string.

## 6. Success criteria
- HR can create a student account, the student receives a real email OTP, verifies, sets a password and logs in.
- HR can show the attendance QR and students can scan it to check in and check out.
- Attendance records, reports and certificates are stored in MongoDB and shown from real data.
- The site is deployed and reachable at the production URL.