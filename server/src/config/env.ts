// config/env.ts
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  BASE_URL: z.string().url(),
  CLIENT_ORIGIN: z.string().url(),
  CACHE_TTL_SECONDS: z.coerce.number().default(3600),
  VISITOR_HASH_SECRET: z.string().min(32),
});

export const env = envSchema.parse(process.env);
