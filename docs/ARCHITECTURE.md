# SMIT BOOTCAMP — Architecture

## 1. Stack
- Next.js App Router (TypeScript, React)
- Tailwind CSS with design tokens in `src/app/globals.css`
- MongoDB Atlas + Mongoose models in `src/lib/models/*`
- Zod validation, Argon2id password hashing
- JWT + DB-backed sessions
- Resend transactional email
- Cloudinary server-side uploads
- Vitest unit tests

## 2. Project layout
```
src/
  app/
    (public)/        public website pages
    (auth)/          login, verify, reset password
    api/             route handlers (server only)
    hr/              HR portal pages
    staff/           Staff portal pages
    mentor/          Mentor portal pages
    student/         Student portal pages
  components/        shared UI components
  lib/
    models/          Mongoose models
    auth/            session, permissions, tokens
    attendance*.ts   attendance rules and helpers
    email.ts         Resend email sender
    audit.ts         audit logging
    db.ts            MongoDB connection (cached, retried)
  docs/              OPERATIONS, PRD, ARCHITECTURE
```

## 3. Data layer
- MongoDB Atlas stores all data. Models live in `src/lib/models/*`.
- One canonical bootcamp: slug `blockchain-8-0`.
- Batches are archived, never hard-deleted. Enrollment history is kept.
- A student has one active batch at a time.
- Attendance is one record per user per day, with an append-only `AttendanceEvent` history.

## 4. Authentication and sessions
- Passwords are hashed with Argon2id.
- Sessions are JWTs backed by a `Session` document. Revocation is immediate.
- OTPs are HMAC-hashed with a 5 minute expiry and max 5 attempts.
- Activation links are single-use, hashed, 24 hour expiry.

## 5. Attendance architecture
- Server time is authoritative. Records are stored in UTC and shown in Asia/Karachi.
- `src/lib/attendance-rules.ts` holds the rule engine (check-in status, checkout eligibility, overnight shifts).
- Two QR flows:
  1. Personal QR: user requests a 45 second challenge; HR scans it. Consumed atomically.
  2. HR session QR: HR shows a 10 minute QR; students scan it with their phone camera.
- Geofencing is optional and only applied to self check-in/out.

## 6. Permissions
- Central service: `src/lib/auth/permissions.ts`.
- Deny-by-default for every non-HR account.
- HR can assign explicit permissions when creating or editing users.

## 7. Audit and security
- `src/lib/audit.ts` writes append-only records with a SHA-256 hash chain.
- Secrets, OTPs, session tokens and raw QR payloads are never logged.
- Security events are recorded for account creation, suspension, OTP failures and QR failures.

## 8. Email
- `src/lib/email.ts` sends through Resend. Every attempt is recorded in `EmailDelivery`.
- Failures are returned to the caller; no success is faked.
- A verified sender domain is required for delivery to real mailboxes.

## 9. Uploads
- Cloudinary only, server-side. Local disk fallback is not used.
- MIME and magic-byte validation, 5 MB limit, rate limiting, `Media` record saved.

## 10. Deployment
- Hosted on Vercel. Environment variables are set in Vercel project settings.
- MongoDB Atlas for data. Resend for email. Cloudinary for uploads.
- Build command: `npm run build -- --webpack`.

## 11. Testing
- Unit tests: `npm test` (Vitest).
- Typecheck: `npx tsc --noEmit`.
- Lint: `npx eslint src`.
- Build: `npm run build -- --webpack`.