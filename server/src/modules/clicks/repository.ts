// modules/clicks/repository.ts
import prisma from "../../config/prisma.js"; // same import style as your stats repository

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
  clickedAt?: string;
};

export type BufferedClick = RecordClickData & { clickedAt: string };

export const clicksRepository = {
  record(data: RecordClickData) {
    const clickedAt = data.clickedAt ? new Date(data.clickedAt) : new Date();

    const createClick = prisma.click.create({
      data: {
        link_id: data.linkId,
        clicked_at: clickedAt,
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
        data: { click_count: { increment: 1 }, last_clicked_at: clickedAt },
      }),
    ]);
  },

  async recordBatch(events: BufferedClick[]) {
    if (events.length === 0) return;

    const ids = [...new Set(events.map((e) => e.linkId))];
    const existing = await prisma.link.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((l) => l.id));
    const valid = events.filter((e) => existingIds.has(e.linkId));
    if (valid.length === 0) return;

    const counters = new Map<string, { count: number; last: Date }>();
    for (const e of valid) {
      if (e.isBot) continue;
      const at = new Date(e.clickedAt);
      const current = counters.get(e.linkId);
      if (!current) {
        counters.set(e.linkId, { count: 1, last: at });
      } else {
        current.count++;
        if (at > current.last) current.last = at;
      }
    }

    await prisma.$transaction([
      prisma.click.createMany({
        data: valid.map((e) => ({
          link_id: e.linkId,
          clicked_at: new Date(e.clickedAt),
          country: e.country,
          device_type: e.deviceType,
          browser: e.browser,
          os: e.os,
          referrer_domain: e.referrerDomain,
          visitor_hash: e.visitorHash,
          is_bot: e.isBot,
        })),
      }),
      ...[...counters].map(([id, c]) =>
        prisma.link.update({
          where: { id },
          data: {
            click_count: { increment: c.count },
            last_clicked_at: c.last,
          },
        }),
      ),
    ]);
  },
};
