import type { Request, Response } from "express";
import type { AuthorizedLink } from "../links/authorize.js";
import { statsQuerySchema } from "./schema.js";
import { statsService } from "./service.js";

export const getStats = async (req: Request, res: Response) => {
  const { days } = statsQuerySchema.parse(req.query); // ZodError goes to your error middleware: 400
  const link = res.locals.link as AuthorizedLink;

  res.set("Cache-Control", "no-store");
  res.json(await statsService.get(link, days));
};
