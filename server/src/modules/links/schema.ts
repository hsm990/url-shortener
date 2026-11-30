import { z } from "zod";

const MAX_URL_LENGTH = 2048;

export const createLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "URL is required")
    .max(MAX_URL_LENGTH, `URL must be at most ${MAX_URL_LENGTH} characters`)
    .refine((value) => {
      try {
        const { protocol } = new URL(value);
        return protocol == "http:" || protocol == "https:";
      } catch {
        return false;
      }
    }, "URL must be a valid http or https URL"),
  alias: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9_-]{3,32}$/,
      "Alias must be 3 to 32 characters: letters, digits, - or _",
    )
    .optional(),
  expiresAt: z.coerce
    .date()
    .refine(
      (date) => date.getTime() > Date.now(),
      "Expiry must be in the future",
    )
    .optional(),
});
export type CreateLinkInput = z.infer<typeof createLinkSchema>;
