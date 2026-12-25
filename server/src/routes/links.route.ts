import { Router } from "express";
import { createLinkSchema } from "../modules/links/schema.js";
import { createLinks } from "../modules/links/controller.js";
import { validateBody } from "../common/validate.js";
import rateLimiter from "../common/rateLimite.js";

const createLinkLimiter = rateLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  message: "Too many links created. Try again later.",
  prefix: "rl:create:",
});

export const linksRouter = Router();
linksRouter.post(
  "/",
  createLinkLimiter,
  validateBody(createLinkSchema),
  createLinks,
);
