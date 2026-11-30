import { Router } from "express";
import { redirectToLink } from "../modules/redirect/controller.js";

export const redirectRouter = Router();
redirectRouter.get("/:code", redirectToLink);
