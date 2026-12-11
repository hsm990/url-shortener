import { linksRepository } from "../links/repository.js";
import appError from "../../common/appError.js";
import { FAIL } from "../../common/httpsStatus.js";
import { cacheService } from "../cache/service.js";
const CODE_FORMAT = /^[a-zA-Z0-9_-]{3,32}$/;

export const redirectService = {
  async resolve(code: string) {
    if (!CODE_FORMAT.test(code)) {
      throw new appError("Link not found", 404, FAIL);
    }
    const cached = await cacheService.getLink(code);
    if (cached.status === "missing")
      throw new appError("Link not found", 404, FAIL);
    if (cached.status === "hit") {
      const { link } = cached;
      if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
        throw new appError("This link has expired", 400, FAIL);
      }
      return { linkId: link.linkId, longUrl: link.longUrl };
    }
    const link = await linksRepository.findByCode(code);
    if (!link) {
      throw new appError("Link not found", 404, FAIL);
    }

    if (!link.is_active) {
      throw new appError("This link is no longer available", 400, FAIL);
    }
    if (link.expires_at && link.expires_at.getTime() <= Date.now()) {
      throw new appError("This link has expired", 400, FAIL);
    }
    await cacheService.setLink(code, {
      linkId: link.id,
      longUrl: link.long_url,
      expiresAt: link.expires_at ? link.expires_at.toISOString() : null,
    });
    return { linkId: link.id, longUrl: link.long_url };
  },
};
