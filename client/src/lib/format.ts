const numberFormatter = new Intl.NumberFormat('en')
const decimalFormatter = new Intl.NumberFormat('en', {
  maximumFractionDigits: 1,
})

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const utcDateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const dateTimeFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const dayFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

const relativeFormatter = new Intl.RelativeTimeFormat('en', {
  numeric: 'auto',
})

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

const DEVICE_LABELS: Record<string, string> = {
  DESKTOP: 'Desktop',
  MOBILE: 'Mobile',
  TABLET: 'Tablet',
  BOT: 'Bot',
  OTHER: 'Other',
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

export function formatAverage(total: number, days: number): string {
  return days > 0 ? decimalFormatter.format(total / days) : '0'
}

export function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date)
}

export function formatUtcDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : utcDateFormatter.format(date)
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date)
}

export function formatDayShort(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? value : dayFormatter.format(date)
}

export function formatRelative(value: string): string {
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return '—'

  const diff = time - Date.now()
  const abs = Math.abs(diff)

  if (abs < 45_000) return 'just now'
  if (abs < 3_600_000) {
    return relativeFormatter.format(Math.round(diff / 60_000), 'minute')
  }
  if (abs < 86_400_000) {
    return relativeFormatter.format(Math.round(diff / 3_600_000), 'hour')
  }
  if (abs < 2_592_000_000) {
    return relativeFormatter.format(Math.round(diff / 86_400_000), 'day')
  }
  if (abs < 31_536_000_000) {
    return relativeFormatter.format(Math.round(diff / 2_592_000_000), 'month')
  }
  return relativeFormatter.format(Math.round(diff / 31_536_000_000), 'year')
}

export function countryName(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return code
  try {
    return regionNames.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

export function deviceName(value: string): string {
  return DEVICE_LABELS[value.toUpperCase()] ?? value
}
