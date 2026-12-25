import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../config/redis.js";

type RateLimiterOptions = {
  windowMs: number;
  limit: number;
  message: string;
  prefix: string;
};

const rateLimiter = ({
  windowMs,
  limit,
  message,
  prefix,
}: RateLimiterOptions) => {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    passOnStoreError: true,
    store: new RedisStore({
      prefix,
      sendCommand: (...args: string[]) =>
        redis.call(...(args as [string, ...string[]])) as Promise<any>,
    }),
    message: { error: { message } },
  });
};

export default rateLimiter;
