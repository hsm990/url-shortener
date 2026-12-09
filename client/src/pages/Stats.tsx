import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ApiError } from '../api/http'
import { fetchStats, type ClickDay, type LinkStats } from '../api/stats'
import { BreakdownList } from '../components/BreakdownList'
import { StatCard } from '../components/StatCard'
import { Footer, Topbar } from '../components/layout'
import {
  countryName,
  deviceName,
  formatAverage,
  formatDate,
  formatDateTime,
  formatDayShort,
  formatNumber,
  formatRelative,
  formatUtcDate,
} from '../lib/format'
import { tokenFromHash, parseLinkInput } from '../lib/stats-token'

const DAY_OPTIONS = [7, 30, 90, 365] as const
type DayRange = (typeof DAY_OPTIONS)[number]

type ChartTooltipProps = {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ClickDay }>
}

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  return (
    <div className="chart-tooltip">
      <span>{formatDayShort(point.date)}</span>
      <strong>
        {formatNumber(point.clicks)} {point.clicks === 1 ? 'click' : 'clicks'}
      </strong>
    </div>
  )
}

function TokenForm({
  value,
  onChange,
  onSubmit,
  autoFocus = false,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  autoFocus?: boolean
}) {
  return (
    <form className="gate-form" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor="token-input">
        Management token
      </label>
      <input
        id="token-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Paste management token"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
      />
      <button
        type="submit"
        className="button button--primary"
        disabled={!value.trim()}
      >
        View stats
      </button>
    </form>
  )
}

function StatsError({
  error,
  code,
  tokenInput,
  onTokenInputChange,
  onTokenSubmit,
  onRetry,
}: {
  error: Error
  code: string
  tokenInput: string
  onTokenInputChange: (value: string) => void
  onTokenSubmit: (event: FormEvent<HTMLFormElement>) => void
  onRetry: () => void
}) {
  const status = error instanceof ApiError ? error.status : 0
  const unauthorized = status === 400 || status === 401 || status === 403
  const notFound = status === 404

  return (
    <section className="error-panel">
      <span className="gate-eyebrow">
        {unauthorized ? 'Access denied' : 'Error'}
      </span>
      <h1>
        {unauthorized
          ? 'That token did not work'
          : notFound
            ? 'Link not found'
            : 'Could not load analytics'}
      </h1>
      <p>
        {unauthorized
          ? 'The management token is missing or invalid. Paste the token you saved when the link was created.'
          : notFound
            ? `No link exists with the code /${code}. Check the URL and try again.`
            : error.message}
      </p>

      {unauthorized && (
        <TokenForm
          value={tokenInput}
          onChange={onTokenInputChange}
          onSubmit={onTokenSubmit}
          autoFocus
        />
      )}

      <div className="error-actions">
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
        <Link className="button" to="/">
          Shorten a new link
        </Link>
      </div>
    </section>
  )
}

function StatsContent({
  data,
  days,
  onDaysChange,
}: {
  data: LinkStats
  days: DayRange
  onDaysChange: (days: DayRange) => void
}) {
  const rangeLabel = `last ${days === 365 ? '12 months' : `${days} days`}`

  return (
    <>
      <Link to="/" className="back-link">
        ← Shorten another link
      </Link>

      <header className="stats-header">
        <div className="stats-heading">
          <span className="stats-eyebrow">Link analytics</span>
          <h1 className="stats-title">/{data.link.code}</h1>
          <a
            className="stats-url"
            href={data.link.longUrl}
            target="_blank"
            rel="noreferrer"
            title={data.link.longUrl}
          >
            {data.link.longUrl}
          </a>
        </div>

        <div className="range-control" role="group" aria-label="Time range">
          {DAY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={`range-button${option === days ? ' range-button--active' : ''}`}
              onClick={() => onDaysChange(option)}
              aria-pressed={option === days}
            >
              {option === 365 ? '1y' : `${option}d`}
            </button>
          ))}
        </div>
      </header>

      <div className="meta-row">
        <span
          className={`badge ${data.link.isActive ? 'badge--ok' : 'badge--off'}`}
        >
          {data.link.isActive ? 'Active' : 'Inactive'}
        </span>
        <span className="meta-item">
          Created {formatDate(data.link.createdAt)}
        </span>
        {data.link.expiresAt && (
          <span className="meta-item">
            Expires {formatDateTime(data.link.expiresAt)}
          </span>
        )}
        <span className="meta-item">
          Last click{' '}
          {data.link.lastClickedAt
            ? formatRelative(data.link.lastClickedAt)
            : 'never'}
        </span>
      </div>

      <section className="stat-grid" aria-label="Summary">
        <StatCard
          label="Clicks"
          value={formatNumber(data.clicks)}
          hint={rangeLabel}
        />
        <StatCard
          label="Unique visitors"
          value={formatNumber(data.uniqueVisitors)}
          hint={rangeLabel}
        />
        <StatCard
          label="Avg / day"
          value={formatAverage(data.clicks, days)}
          hint="in range"
        />
        <StatCard
          label="Lifetime clicks"
          value={formatNumber(data.link.totalClicks)}
          hint="all time"
        />
      </section>

      <section className="panel chart-panel">
        <div className="panel-head">
          <h2 className="panel-title">Clicks over time</h2>
          <span className="panel-subtitle">
            {formatUtcDate(data.range.since)} — today
          </span>
        </div>

        {data.clicks > 0 ? (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart
                data={data.clicksByDay}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="clicks-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--accent)"
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--accent)"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDayShort}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                />
                <YAxis
                  allowDecimals={false}
                  width={36}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ stroke: 'var(--border-strong)' }}
                />
                <Area
                  type="monotone"
                  dataKey="clicks"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  fill="url(#clicks-fill)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="empty-note empty-note--chart">
            No clicks in this range yet.
          </p>
        )}
      </section>

      <div className="breakdown-grid">
        <BreakdownList
          title="Top countries"
          entries={data.countries}
          formatName={countryName}
        />
        <BreakdownList title="Referrers" entries={data.referrers} />
        <BreakdownList title="Browsers" entries={data.browsers} />
        <BreakdownList title="Operating systems" entries={data.os} />
        <BreakdownList
          title="Devices"
          entries={data.devices}
          formatName={deviceName}
        />
      </div>
    </>
  )
}

function Stats() {
  const { code: codeParam } = useParams()
  const code = codeParam?.trim() ?? ''
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [tokenInput, setTokenInput] = useState('')
  const [linkInput, setLinkInput] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  const token = tokenFromHash(location.hash)
  const daysParam = Number(searchParams.get('days'))
  const days: DayRange =
    DAY_OPTIONS.find((option) => option === daysParam) ?? 30

  const statsQuery = useQuery({
    queryKey: ['stats', code, token, days],
    queryFn: () => fetchStats(code, token ?? '', days),
    enabled: Boolean(code && token),
    staleTime: 30_000,
  })

  function handleLinkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const parsed = parseLinkInput(linkInput)

    if (!parsed) {
      setLinkError(
        'Enter a short link or code like aB3xK9q.' +
          ' A full stats link with its token also works.',
      )
      return
    }

    setLinkError(null)
    setLinkInput('')

    const hash = parsed.token
      ? `#token=${encodeURIComponent(parsed.token)}`
      : ''

    navigate(`/stats/${encodeURIComponent(parsed.code)}${hash}`)
  }

  function handleTokenSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = tokenInput.trim()
    if (!value) return

    setTokenInput('')
    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: `#token=${encodeURIComponent(value)}`,
      },
      { replace: true },
    )
  }

  function handleDaysChange(next: DayRange) {
    const params = new URLSearchParams(searchParams)
    params.set('days', String(next))
    navigate(
      {
        pathname: location.pathname,
        search: `?${params.toString()}`,
        hash: location.hash,
      },
      { replace: true },
    )
  }

  return (
    <div className="page">
      <Topbar note="Analytics" />

      <main className={code && token ? 'stats-main' : 'gate-main'}>
        {!code ? (
          <section className="gate-card">
            <span className="gate-eyebrow">Private analytics</span>
            <h1>Find a link's stats</h1>
            <p>
              Paste the short link, the stats link, or just the code after the
              slash. You will be asked for the management token next.
            </p>
            <form className="gate-form" onSubmit={handleLinkSubmit}>
              <label className="sr-only" htmlFor="link-input">
                Short link or code
              </label>
              <input
                id="link-input"
                value={linkInput}
                onChange={(event) => {
                  setLinkInput(event.target.value)
                  if (linkError) setLinkError(null)
                }}
                placeholder="https://sho.rt/aB3xK9q or aB3xK9q"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
              <button
                type="submit"
                className="button button--primary"
                disabled={!linkInput.trim()}
              >
                Continue
              </button>
            </form>
            {linkError && (
              <p className="form-error gate-error" role="alert">
                {linkError}
              </p>
            )}
            <Link className="gate-back" to="/">
              Shorten a new link instead
            </Link>
          </section>
        ) : !token ? (
          <section className="gate-card">
            <span className="gate-eyebrow">Private analytics</span>
            <h1>Open your link stats</h1>
            <p>
              Stats for <strong>/{code}</strong> are protected. Paste the
              management token that was shown when the link was created.
            </p>
            <TokenForm
              value={tokenInput}
              onChange={setTokenInput}
              onSubmit={handleTokenSubmit}
              autoFocus
            />
            <div className="gate-links">
              <Link className="gate-back" to="/stats">
                Use a different link
              </Link>
              <Link className="gate-back" to="/">
                Shorten a new link
              </Link>
            </div>
          </section>
        ) : statsQuery.isPending ? (
          <div className="loading-panel" role="status">
            <span className="spinner" aria-hidden="true" />
            Loading analytics…
          </div>
        ) : statsQuery.isError ? (
          <StatsError
            error={statsQuery.error}
            code={code}
            tokenInput={tokenInput}
            onTokenInputChange={setTokenInput}
            onTokenSubmit={handleTokenSubmit}
            onRetry={() => {
              void statsQuery.refetch()
            }}
          />
        ) : statsQuery.data ? (
          <StatsContent
            data={statsQuery.data}
            days={days}
            onDaysChange={handleDaysChange}
          />
        ) : null}
      </main>

      <Footer>
        <span>Bot traffic is excluded from these numbers.</span>
        <span>Ranges use UTC days.</span>
      </Footer>
    </div>
  )
}

export default Stats
