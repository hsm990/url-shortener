import { Router } from "express";
import { redirectToLink } from "../modules/redirect/controller.js";
import rateLimiter from "../common/rateLimite.js";

const redirectLimiter = rateLimiter({
  windowMs: 60 * 1000,
  limit: 300,
  message: "Too many requests. Try again later.",
  prefix: "rl:redirect:",
});

export const redirectRouter = Router();
redirectRouter.get("/:code", redirectLimiter, redirectToLink);
