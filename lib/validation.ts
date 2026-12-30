import { z } from "zod";

// Every message we wrote ourselves is registered here by msg(). firstError() only passes
// those on to users: Zod's built-in messages ("Invalid input: expected string, received
// undefined") describe our schemas and are replaced by a generic line.
const FRIENDLY = new Set<string>();
const msg = (text: string) => (FRIENDLY.add(text), text);

// Shared input schemas. The server always runs them (server actions, route handlers);
// client components may reuse them for friendlier messages, but the client is never trusted.

// ---- Limits (keep in step with the database constraints in supabase/migrations) ----
export const MAX_EMAIL_LENGTH = 254;
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores everything past 72 bytes
export const MAX_TITLE_LENGTH = 255;
export const MAX_BODY_LENGTH = 500_000;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;

// ---- Auth forms ----------------------------------------------------------------------
export const emailSchema = z
  .string()
  .trim()
  .min(1, msg("Enter your email address."))
  .max(MAX_EMAIL_LENGTH, msg("That email address is too long."))
  .pipe(z.email(msg("Enter a valid email address.")));

// Logging in: accept any existing password (it may predate current rules), just bound it.
export const loginPasswordSchema = z
  .string()
  .min(1, msg("Enter your password."))
  .max(MAX_PASSWORD_LENGTH * 4, msg("That password is too long."));

// Choosing a new password (sign-up, reset).
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, msg(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`))
  .refine((p) => new TextEncoder().encode(p).length <= MAX_PASSWORD_LENGTH, {
    message: msg(`Password must be at most ${MAX_PASSWORD_LENGTH} bytes.`),
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});
export const signupSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
});
export const resetRequestSchema = z.object({ email: emailSchema });
export const updatePasswordSchema = z.object({ password: newPasswordSchema });

/** The first validation message, or a fallback. */
export function firstError(error: z.ZodError): string {
  const message = error.issues[0]?.message;
  return message && FRIENDLY.has(message) ? message : "Check your input and try again.";
}

// ---- URL / query parameters ----------------------------------------------------------
// Where /auth/callback may send the user afterwards. An allowlist (not "starts with /")
// so tricks like "/\evil.com", "//evil.com" or "/%2f%2fevil.com" can never redirect off-site.
export const callbackParamsSchema = z.object({
  code: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[A-Za-z0-9._~-]+$/)
    .nullable()
    .catch(null),
  next: z.enum(["/notes", "/reset-password"]).catch("/notes"),
});

// The ?error= value /login understands; anything else is ignored.
export const loginErrorParamSchema = z.enum(["oauth", "link"]).nullable().catch(null);

// ---- Notes ---------------------------------------------------------------------------
export const noteIdSchema = z.uuid();

export const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(MAX_TAG_LENGTH);

export const noteSaveSchema = z.object({
  id: noteIdSchema,
  title: z.string().max(MAX_TITLE_LENGTH, msg(`Titles can be at most ${MAX_TITLE_LENGTH} characters.`)),
  body: z.string().max(MAX_BODY_LENGTH, msg("This note is too long to save.")),
  pinned: z.boolean(),
  tags: z
    .array(tagSchema)
    .max(MAX_TAGS, msg(`At most ${MAX_TAGS} tags per note.`))
    .transform((tags) => [...new Set(tags)]),
  deleted_at: z.iso.datetime({ offset: true }).nullable(),
});
export type NoteSaveInput = z.input<typeof noteSaveSchema>;

// ---- File uploads --------------------------------------------------------------------
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const imageFileSchema = z.object({
  type: z.enum(IMAGE_TYPES, msg("Only PNG, JPEG, GIF or WebP images can be added.")),
  size: z
    .number()
    .int()
    .positive(msg("That file is empty."))
    .max(MAX_IMAGE_BYTES, msg("Images must be 5 MB or smaller.")),
});
