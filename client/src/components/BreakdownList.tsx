import type { BreakdownEntry } from '../api/stats'
import { formatNumber } from '../lib/format'

type Props = {
  title: string
  entries: BreakdownEntry[]
  formatName?: (name: string) => string
  emptyLabel?: string
}

export function BreakdownList({
  title,
  entries,
  formatName = (name) => name,
  emptyLabel = 'No data in this range.',
}: Props) {
  const max = entries.reduce((highest, entry) => Math.max(highest, entry.count), 0)
  const total = entries.reduce((sum, entry) => sum + entry.count, 0)

  return (
    <section className="panel breakdown">
      <h2 className="panel-title">{title}</h2>
      {entries.length === 0 ? (
        <p className="empty-note">{emptyLabel}</p>
      ) : (
        <ul className="breakdown-list">
          {entries.map((entry) => {
            const percent = total > 0 ? Math.round((entry.count / total) * 100) : 0
            const name = formatName(entry.name)

            return (
              <li className="breakdown-row" key={entry.name}>
                <div className="breakdown-head">
                  <span className="breakdown-name" title={name}>
                    {name}
                  </span>
                  <span className="breakdown-count">
                    {formatNumber(entry.count)}
                    <span className="breakdown-percent">{percent}%</span>
                  </span>
                </div>
                <div className="breakdown-track" aria-hidden="true">
                  <span
                    className="breakdown-bar"
                    style={{
                      width: `${max > 0 ? (entry.count / max) * 100 : 0}%`,
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
