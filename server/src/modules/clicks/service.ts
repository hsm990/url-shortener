// modules/clicks/service.ts
import { createHmac } from "node:crypto";
import { isbot } from "isbot";
import { UAParser } from "ua-parser-js";
import geoip from "geoip-lite";
import { env } from "../../config/env.js";
import { clicksBuffer } from "./buffer.js";
import {
  clicksRepository,
  type BufferedClick,
  type DeviceType,
} from "./repository.js";

type RecordInput = {
  linkId: string;
  ip: string | undefined;
  userAgent: string | undefined;
  referer: string | undefined;
};

function normalizeIp(ip: string | undefined): string {
  return (ip ?? "").replace(/^::ffff:/, "");
}

function visitorHash(ip: string, userAgent: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", `${env.VISITOR_HASH_SECRET}:${day}`)
    .update(`${ip}|${userAgent}`)
    .digest("hex"); // 64 hex chars
}

function referrerDomain(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).hostname.replace(/^www\./, "").slice(0, 255);
  } catch {
    return null;
  }
}

function deviceTypeFrom(
  uaType: string | undefined,
  bot: boolean,
  hasUa: boolean,
): DeviceType {
  if (bot) return "BOT";
  if (!hasUa) return "OTHER";
  if (uaType === "mobile") return "MOBILE";
  if (uaType === "tablet") return "TABLET";
  if (uaType === undefined) return "DESKTOP";
  return "OTHER";
}

export const clicksService = {
  async record(input: RecordInput): Promise<void> {
    try {
      const ip = normalizeIp(input.ip);
      const userAgent = input.userAgent ?? "";
      const hasUa = userAgent.length > 0;

      const ua = new UAParser(userAgent).getResult();
      const bot = hasUa && isbot(userAgent);

      const event: BufferedClick = {
        linkId: input.linkId,
        country: geoip.lookup(ip)?.country ?? null,
        deviceType: deviceTypeFrom(ua.device.type, bot, hasUa),
        browser: ua.browser.name?.slice(0, 50) ?? null,
        os: ua.os.name?.slice(0, 50) ?? null,
        referrerDomain: referrerDomain(input.referer),
        visitorHash: visitorHash(ip, userAgent),
        isBot: bot,
        clickedAt: new Date().toISOString(),
      };

      try {
        await clicksBuffer.enqueue(event);
      } catch (error) {
        console.error("Click buffer unavailable, writing directly", error);
        await clicksRepository.record(event);
      }
    } catch (error) {
      console.error("Failed to record click", error);
    }
  },
};
