import { request } from './http'

export type ClickDay = {
  date: string
  clicks: number
}

export type BreakdownEntry = {
  name: string
  count: number
}

export type StatsLink = {
  code: string
  longUrl: string
  isActive: boolean
  expiresAt: string | null
  createdAt: string
  lastClickedAt: string | null
  totalClicks: number
}

export type LinkStats = {
  link: StatsLink
  range: { days: number; since: string }
  clicks: number
  uniqueVisitors: number
  clicksByDay: ClickDay[]
  countries: BreakdownEntry[]
  devices: BreakdownEntry[]
  browsers: BreakdownEntry[]
  os: BreakdownEntry[]
  referrers: BreakdownEntry[]
}

export function fetchStats(
  code: string,
  token: string,
  days: number,
): Promise<LinkStats> {
  return request<LinkStats>(
    `/api/links/${encodeURIComponent(code)}/stats?days=${days}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
}
