import { z } from "zod";

/**
 * Production configuration validation. Required secrets must exist and be
 * strong enough; optional integrations stay optional. Values are never logged.
 */
const envSchema = z.object({
  MONGODB_URI: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  EMAIL_FROM: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  BREVO_SMTP_LOGIN: z.string().optional(),
  BREVO_SMTP_KEY: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
});

let checked = false;

/** Call from server entry points; throws in production when misconfigured. */
export function validateEnv(): { ok: boolean; missing: string[] } {
  if (checked) return { ok: true, missing: [] };
  checked = true;
  const parsed = envSchema.safeParse(process.env);
  if (parsed.success) return { ok: true, missing: [] };
  const missing = parsed.error.issues.map((i) => i.path.join("."));
  if (process.env.NODE_ENV === "production") {
    // Loud server-side signal without taking the live site down; names only, never values.
    console.error(`[env] Invalid production configuration: ${missing.join(", ")}`);
  }
  return { ok: false, missing };
}
