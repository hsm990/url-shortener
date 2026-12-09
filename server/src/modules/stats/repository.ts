import { Prisma } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";

type Column = "country" | "device_type" | "browser" | "os" | "referrer_domain";

export const statsRepository = {
  async summary(linkId: string, since: Date) {
    const rows = await prisma.$queryRaw<{ clicks: number; visitors: number }[]>`
      SELECT COUNT(*)::int AS clicks,
             COUNT(DISTINCT visitor_hash)::int AS visitors
      FROM "Click"
      WHERE link_id = ${linkId} AND clicked_at >= ${since} AND is_bot = false`;
    return rows[0] ?? { clicks: 0, visitors: 0 };
  },

  clicksByDay(linkId: string, since: Date) {
    return prisma.$queryRaw<{ day: string; clicks: number }[]>`
      SELECT to_char((clicked_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS clicks
      FROM "Click"
      WHERE link_id = ${linkId} AND clicked_at >= ${since} AND is_bot = false
      GROUP BY 1 ORDER BY 1`;
  },

  breakdown(linkId: string, since: Date, column: Column, limit = 10) {
    return prisma.$queryRaw<{ value: string | null; count: number }[]>`
      SELECT ${Prisma.raw(`"${column}"`)}::text AS value, COUNT(*)::int AS count
      FROM "Click"
      WHERE link_id = ${linkId} AND clicked_at >= ${since} AND is_bot = false
      GROUP BY 1 ORDER BY count DESC LIMIT ${limit}`;
  },
};
