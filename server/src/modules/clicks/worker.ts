import { redis } from "../../config/redis.js";
import { CLICK_BUFFER_KEY } from "./buffer.js";
import { clicksRepository, type BufferedClick } from "./repository.js";

const FLUSH_INTERVAL_MS = 3000;
const BATCH_SIZE = 500;
const MAX_BATCHES_PER_RUN = 20;

let timer: NodeJS.Timeout | null = null;
let flushing = false;

async function flushOnce(): Promise<boolean> {
  const raw = await redis.lpop(CLICK_BUFFER_KEY, BATCH_SIZE);
  if (!raw || raw.length === 0) return false;

  const events: BufferedClick[] = [];
  for (const item of raw) {
    try {
      events.push(JSON.parse(item) as BufferedClick);
    } catch {}
  }

  try {
    await clicksRepository.recordBatch(events);
  } catch (error) {
    console.error("Click flush failed, putting the batch back", error);
    try {
      await redis.rpush(CLICK_BUFFER_KEY, ...raw);
    } catch (requeueError) {
      console.error("Could not re-queue the batch, clicks lost", requeueError);
    }
    return false;
  }

  return raw.length === BATCH_SIZE;
}

export async function flushClicks(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {
      if (!(await flushOnce())) break;
    }
  } catch (error) {
    console.error("Click flush error", error);
  } finally {
    flushing = false;
  }
}

export function startClickFlusher(): void {
  timer = setInterval(() => void flushClicks(), FLUSH_INTERVAL_MS);
}

export async function stopClickFlusher(): Promise<void> {
  if (timer) clearInterval(timer);
  await flushClicks();
}
