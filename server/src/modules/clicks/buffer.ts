import { redis } from "../../config/redis.js";
import type { BufferedClick } from "./repository.js";

export const CLICK_BUFFER_KEY = "clicks:buffer";
const MAX_BUFFER_SIZE = 100_000;

export const clicksBuffer = {
  async enqueue(event: BufferedClick): Promise<void> {
    await redis
      .multi()
      .rpush(CLICK_BUFFER_KEY, JSON.stringify(event))
      .ltrim(CLICK_BUFFER_KEY, -MAX_BUFFER_SIZE, -1) // memory cap: keep the newest 100k
      .exec();
  },
};
