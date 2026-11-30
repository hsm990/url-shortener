import { Router } from "express";
import { createLinkSchema } from "../modules/links/schema.js";
import { createLinks } from "../modules/links/controller.js";
import { validateBody } from "../common/validate.js";
export const linksRouter = Router();
linksRouter.post("/", validateBody(createLinkSchema), createLinks);
