import { Router } from "express";
import { authorizeLink } from "../modules/links/authorize.js";
import { getStats } from "../modules/stats/controller.js";

export const statsRouter = Router();
statsRouter.get("/:code/stats", authorizeLink, getStats);
