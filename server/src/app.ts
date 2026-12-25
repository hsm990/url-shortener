import express from "express";
import cors from "cors";
import helmet from "helmet";
import prisma from "./config/prisma.js";
import { env } from "./config/env.js";
import errorMiddleware from "./middleware/error.middleware.js";
import { linksRouter } from "./routes/links.route.js";
import { redirectRouter } from "./routes/redirect.route.js";
import { statsRouter } from "./routes/stats.route.js";
const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(express.json());
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.get("/api/v1/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok", db: "connected" });
});
app.use("/api/v1/links", linksRouter);
app.use("/api/links", statsRouter);

app.use(redirectRouter);
app.use(errorMiddleware);

export default app;
