# SMIT BOOTCAMP

Enterprise education management platform. Learn. Build. Innovate.

## Stack
Next.js 16 (App Router), TypeScript, Tailwind v4, MongoDB/Mongoose, Argon2id, jose sessions, Zod, Brevo transactional email.

## Email (Brevo)
Set `BREVO_API_KEY` (server-only Brevo HTTP API key, starts with `xkeysib-` — an `xsmtpsib-` SMTP key will not work) and `EMAIL_FROM` (a Brevo-verified sender, e.g. `SMIT BOOTCAMP <no-reply@yourdomain.com>`) in `.env.local` / Vercel env settings. See `.env.example`.

## Setup
1. Copy `.env.example` to `.env.local` and fill values.
2. `npm install`
3. `npm run dev`
4. Provision HR via `POST /api/setup/hr` with header `x-setup-token: $HR_SETUP_TOKEN` and body `{name,email,password}` (only if no HR exists). Or run `node scripts/provision-hr.mjs`.

## Roles
HR (muhammadibsam63@gmail.com), Staff, Mentor, Student. No public internal signup.

## Docker
`docker compose up --build`. Mongo data persists in named volume `mongo_data`. `docker compose down -v` deletes data.

## Build
`npm run build` (webpack) then `npm start`.

## Tests
TypeScript: `npx tsc --noEmit`. Build verified.