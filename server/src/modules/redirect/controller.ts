import type { Request, Response } from "express";
import { redirectService } from "./service.js";
import { clicksService } from "../clicks/service.js";

export const redirectToLink = async (req: Request, res: Response) => {
  const target = await redirectService.resolve(req.params.code as string);

  res.set("Cache-Control", "no-store");
  res.redirect(302, target.longUrl);

  if (req.method === "HEAD") return; // link previews and prefetch checks are not visits

  void clicksService.record({
    linkId: target.linkId,
    ip: req.ip,
    userAgent: req.get("user-agent"),
    referer: req.get("referer"),
  });
};
