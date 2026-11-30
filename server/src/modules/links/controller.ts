import type { Request, Response } from "express";
import { linksService } from "./service.js";
import type { CreateLinkInput } from "./schema.js";

export const createLinks = async (req: Request, res: Response) => {
  const input = req.body as CreateLinkInput;
  const result = await linksService.createLink(input);

  res.set("Cache-Control", "no-store");
  res.status(201).json(result);
};
