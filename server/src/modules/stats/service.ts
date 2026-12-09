import type { AuthorizedLink } from "../links/authorize.js";
import { statsRepository } from "./repository.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfRange(days: number): Date {
  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return new Date(todayUtc - (days - 1) * DAY_MS);
}

function fillDays(
  since: Date,
  days: number,
  rows: { day: string; clicks: number }[],
) {
  const byDay = new Map(rows.map((r) => [r.day, r.clicks]));
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(since.getTime() + i * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return { date, clicks: byDay.get(date) ?? 0 };
  });
}

const label =
  (fallback: string) => (r: { value: string | null; count: number }) => ({
    name: r.value ?? fallback,
    count: r.count,
  });

export const statsService = {
  async get(link: AuthorizedLink, days: number) {
    const since = startOfRange(days);

    const [summary, byDay, countries, devices, browsers, os, referrers] =
      await Promise.all([
        statsRepository.summary(link.id, since),
        statsRepository.clicksByDay(link.id, since),
        statsRepository.breakdown(link.id, since, "country"),
        statsRepository.breakdown(link.id, since, "device_type"),
        statsRepository.breakdown(link.id, since, "browser"),
        statsRepository.breakdown(link.id, since, "os"),
        statsRepository.breakdown(link.id, since, "referrer_domain"),
      ]);

    return {
      link: {
        code: link.code,
        longUrl: link.long_url,
        isActive: link.is_active,
        expiresAt: link.expires_at,
        createdAt: link.created_at,
        lastClickedAt: link.last_clicked_at,
        totalClicks: link.click_count,
      },
      range: { days, since: since.toISOString() },
      clicks: summary.clicks,
      uniqueVisitors: summary.visitors,
      clicksByDay: fillDays(since, days, byDay),
      countries: countries.map(label("Unknown")),
      devices: devices.map(label("Other")),
      browsers: browsers.map(label("Unknown")),
      os: os.map(label("Unknown")),
      referrers: referrers.map(label("Direct")),
    };
  },
};
