import "dotenv/config";
import prisma from "./config/prisma.js";
import { redis } from "./config/redis.js";
import { env } from "./config/env.js";
import {
  startClickFlusher,
  stopClickFlusher,
} from "./modules/clicks/worker.js";

const REDIS_READY_TIMEOUT_MS = 5000;

function waitForRedisReady(): Promise<void> {
  if (redis.status === "ready") return Promise.resolve();

  return new Promise((resolve) => {
    let timer: NodeJS.Timeout;
    const onReady = () => {
      clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(() => {
      redis.off("ready", onReady);
      console.warn(
        `Redis not ready after ${REDIS_READY_TIMEOUT_MS}ms, starting without rate limiting`,
      );
      resolve();
    }, REDIS_READY_TIMEOUT_MS);
    timer.unref();
    redis.once("ready", onReady);
  });
}

async function main() {
  await prisma.$connect();
  console.log("Connected to database");

  await waitForRedisReady();
  const { default: app } = await import("./app.js");

  const server = app.listen(env.PORT, () => {
    console.log("Listening on port", env.PORT);
  });

  startClickFlusher();

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);

    setTimeout(() => process.exit(1), 10_000).unref();

    server.close();
    server.closeIdleConnections();

    try {
      await stopClickFlusher();
      await redis.quit();
      await prisma.$disconnect();
    } catch (error) {
      console.error("Error during shutdown", error);
    }
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
