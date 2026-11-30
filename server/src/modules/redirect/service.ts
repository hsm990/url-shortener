import { linksRepository } from "../links/repository.js";
import appError from "../../common/appError.js";
import { FAIL } from "../../common/httpsStatus.js";
const CODE_FORMAT = /^[a-zA-Z0-9_-]{3,32}$/;

export const redirectService = {
  async resolve(code: string) {
    if (!CODE_FORMAT.test(code)) {
      throw new appError("Link not found", 404, FAIL);
    }

    // 2. lookup by code (uses the unique index)
    const link = await linksRepository.findByCode(code);
    if (!link) {
      throw new appError("Link not found", 404, FAIL);
    }

    // 3. state checks
    if (!link.is_active) {
      throw new appError("This link is no longer available", 400, FAIL);
    }
    if (link.expires_at && link.expires_at.getTime() <= Date.now()) {
      throw new appError("This link has expired", 400, FAIL);
    }

    return { linkId: link.id, longUrl: link.long_url };
  },
};
