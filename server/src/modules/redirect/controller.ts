import type { Request, Response } from "express";
import { redirectService } from "./service.js";

export const redirectToLink = async (req: Request, res: Response) => {
  const target = await redirectService.resolve(req.params.code as string);

  res.set("Cache-Control", "no-store");
  res.redirect(302, target.longUrl);
};
