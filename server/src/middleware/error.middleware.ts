import appError from "../common/appError.js";
import type { Request, Response, NextFunction } from "express";

export default function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  console.error(err);
  if (err instanceof appError) {
    return res
      .status(err.statusCode)
      .json({ error: { message: err.message, status: err.statusText } });
  }
  return res.status(500).json({ error: { message: "Something went wrong" } });
}
