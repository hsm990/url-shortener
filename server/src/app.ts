import express from "express";
import cors from "cors";
import helmet from "helmet";
import { asyncHandler } from "./common/asyncHandler.js";
import prisma from "./config/prisma.js";
import errorMiddleware from "./middleware/error.middleware.js";
const app = express();
app.use(helmet());
app.use(express.json());
app.use(
  cors({
    origin: "http://localhost:3000",
    credentials: true,
  }),
);
app.get(
  "/api/v1/health",
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", db: "connected" });
  }),
);
app.use(errorMiddleware);

export default app;
