import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import appError from "../../common/appError.js";
import { env } from "../../config/env.js";
import { FAIL, type httpsStatus } from "../../common/httpsStatus.js";
import { isUniqueViolation } from "../../shared/utils/prisma-errors.js";
import { linksRepository } from "./repository.js";
import type { CreateLinkInput } from "./schema.js";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const CODE_LENGTH = 7;
const MAX_CODE_ATTEMPTS = 5;
const RESERVED_CODES = new Set([
  "api",
  "admin",
  "login",
  "logout",
  "stats",
  "health",
  "static",
  "assets",
  "favicon.ico",
  "robots.txt",
]);
function generateCode(length = CODE_LENGTH): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += BASE62[randomInt(BASE62.length)];
  }
  return code;
}
function generateToken(): string {
  return randomBytes(32).toString("base64url");
}
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex"); // 64 hex chars
}
export function tokenMatchesHash(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashToken(token));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}
function buildShortUrl(code: string): string {
  return `${env.BASE_URL.replace(/\/+$/, "")}/${code}`;
}
export const linksService = {
  async createLink(input: CreateLinkInput) {
    const manageToken = generateToken();
    const manageTokenHash = hashToken(manageToken);
    const expiresAt = input.expiresAt ?? null;

    let link;

    if (input.alias) {
      if (RESERVED_CODES.has(input.alias.toLowerCase())) {
        throw new appError("This alias is not available", 404, FAIL);
      }
      try {
        link = await linksRepository.create({
          code: input.alias,
          longUrl: input.url,
          isCustomAlias: true,
          expiresAt,
          manageTokenHash,
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new appError("This alias is not available", 404, FAIL);
        }
        throw error;
      }
    } else {
      for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
        try {
          link = await linksRepository.create({
            code: generateCode(),
            longUrl: input.url,
            isCustomAlias: false,
            expiresAt,
            manageTokenHash,
          });
          break;
        } catch (error) {
          if (!isUniqueViolation(error) || attempt === MAX_CODE_ATTEMPTS) {
            throw error;
          }
        }
      }
    }

    if (!link) {
      throw new Error("Could not create link");
    }

    return {
      code: link.code,
      shortUrl: buildShortUrl(link.code),
      expiresAt: link.expires_at,
      manageToken,
    };
  },
};
