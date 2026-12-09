import type { NextFunction, Request, Response } from "express";
import { linksRepository } from "./repository.js";
import { tokenMatchesHash } from "./service.js";
import apperror from "../../common/appError.js";
import { FAIL } from "../../common/httpsStatus.js";
export type AuthorizedLink = NonNullable<
  Awaited<ReturnType<typeof linksRepository.findByCode>>
>;

export const authorizeLink = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const header = req.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new apperror("Management token required", 400, FAIL);

  const link = await linksRepository.findByCode(req.params.code as string);
  if (!link) throw new apperror("Link not found", 404, FAIL);

  if (!tokenMatchesHash(token, link.manage_token_hash)) {
    throw new apperror("Invalid management token", 403, FAIL);
  }

  res.locals.link = link;
  next();
};
