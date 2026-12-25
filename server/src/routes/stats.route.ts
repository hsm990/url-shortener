import { Router } from "express";
import { authorizeLink } from "../modules/links/authorize.js";
import { getStats } from "../modules/stats/controller.js";
import rateLimiter from "../common/rateLimite.js";

const statsLimiter = rateLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  message: "Too many requests. Try again later.",
  prefix: "rl:stats:",
});

export const statsRouter = Router();
statsRouter.get("/:code/stats", statsLimiter, authorizeLink, getStats);
