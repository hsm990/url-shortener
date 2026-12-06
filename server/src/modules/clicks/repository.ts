import prisma from "../../config/prisma.js";

export type DeviceType = "DESKTOP" | "MOBILE" | "TABLET" | "BOT" | "OTHER";

export type RecordClickData = {
  linkId: string;
  country: string | null;
  deviceType: DeviceType;
  browser: string | null;
  os: string | null;
  referrerDomain: string | null;
  visitorHash: string;
  isBot: boolean;
};

export const clicksRepository = {
  record(data: RecordClickData) {
    const createClick = prisma.click.create({
      data: {
        link_id: data.linkId,
        country: data.country,
        device_type: data.deviceType,
        browser: data.browser,
        os: data.os,
        referrer_domain: data.referrerDomain,
        visitor_hash: data.visitorHash,
        is_bot: data.isBot,
      },
    });

    if (data.isBot) return createClick;

    return prisma.$transaction([
      createClick,
      prisma.link.update({
        where: { id: data.linkId },
        data: { click_count: { increment: 1 }, last_clicked_at: new Date() },
      }),
    ]);
  },
};
