import { redis } from "../../config/redis.js";
import { env } from "../../config/env.js";

export type CachedLink = {
  linkId: string;
  longUrl: string;
  expiresAt: string | null;
};

export type CacheLookup =
  | { status: "hit"; link: CachedLink }
  | { status: "missing" }
  | { status: "miss" };

const linkKey = (code: string) => `link:${code}`;
const missingKey = (code: string) => `link:${code}:missing`;
const MISSING_TTL_SECONDS = 60;

export const cacheService = {
  async getLink(code: string): Promise<CacheLookup> {
    if (!env.CACHE_ENABLED) return { status: "miss" };
    try {
      const [raw, missing] = await redis.mget(linkKey(code), missingKey(code));
      if (raw) return { status: "hit", link: JSON.parse(raw) as CachedLink };
      if (missing) return { status: "missing" };
      return { status: "miss" };
    } catch (error) {
      console.error("Cache read failed", error);
      return { status: "miss" };
    }
  },

  async setLink(code: string, link: CachedLink): Promise<void> {
    if (!env.CACHE_ENABLED) return;
    try {
      let ttl = env.CACHE_TTL_SECONDS;
      if (link.expiresAt) {
        const secondsLeft = Math.floor(
          (new Date(link.expiresAt).getTime() - Date.now()) / 1000,
        );
        if (secondsLeft <= 0) return;
        ttl = Math.min(ttl, secondsLeft);
      }
      await redis.set(linkKey(code), JSON.stringify(link), "EX", ttl);
    } catch (error) {
      console.error("Cache write failed", error);
    }
  },

  async setMissing(code: string): Promise<void> {
    if (!env.CACHE_ENABLED) return;
    try {
      await redis.set(missingKey(code), "1", "EX", MISSING_TTL_SECONDS);
    } catch (error) {
      console.error("Cache write failed", error);
    }
  },

  async invalidate(code: string): Promise<void> {
    try {
      await redis.del(linkKey(code), missingKey(code));
    } catch (error) {
      console.error("Cache invalidation failed", error);
    }
  },
};
