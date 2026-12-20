import { useEffect, useState } from 'react'
import { CalendarClock, Search, TriangleAlert } from 'lucide-react'
import { getDueToday } from '../api'
import { formatDate, formatINR } from '../format'
import Avatar from './Avatar'
import SentimentBadge from './SentimentBadge'

/** Fix 8: clock time for this session's visits, follow-up date for the rest. */
function visitWhen(visit) {
  if (visit.timestamp) return visit.timestamp
  if (visit.follow_up_date) return `Follow-up ${formatDate(visit.follow_up_date)}`
  return 'Time not recorded'
}

const FILTERS = [
  { label: 'All', test: () => true },
  { label: 'At-Risk', test: (v) => v.sentiment === 'At-Risk' || v.risk_alert !== null },
  { label: 'Has Payment Promise', test: (v) => v.promised.payment_amount !== null },
]

export default function ManagerDashboard({ visits, loading, selectedId, newId, onSelect }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')

  // Fix 9: GET /api/visits/due-today is the server's own answer and accounts
  // for the IST date. The client-side filter stays as the fallback.
  const localDueToday = visits.filter((v) => v.is_due_today)
  const [serverDueToday, setServerDueToday] = useState(null)

  useEffect(() => {
    let cancelled = false
    getDueToday()
      .then((rows) => !cancelled && setServerDueToday(rows))
      .catch(() => !cancelled && setServerDueToday(null))
    return () => {
      cancelled = true
    }
  }, [visits])

  const dueToday = serverDueToday ?? localDueToday

  const needle = query.trim().toLowerCase()
  const { test } = FILTERS.find((f) => f.label === filter)
  const shown = visits.filter(
    (v) => test(v) && `${v.client_name}\n${v.visit_summary}`.toLowerCase().includes(needle)
  )

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <section aria-label="Manager dashboard">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-3xl font-bold tracking-tight">Field visits</h1>
        <p className="text-muted">{today}</p>
      </div>

      {!loading && <DueToday visits={dueToday} onSelect={onSelect} />}

      <div className="card mt-4 animate-rise overflow-hidden [animation-delay:200ms]">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 sm:p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              id="visit-search"
              aria-label="Search visits"
              placeholder="Search client or summary"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 w-full rounded-full border border-line bg-canvas pl-10 pr-3 text-base placeholder:text-muted sm:text-sm"
            />
          </div>
          <div role="group" aria-label="Filter visits" className="flex flex-wrap gap-1">
            {FILTERS.map(({ label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={filter === label}
                onClick={() => setFilter(label)}
                className={`min-h-9 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors ${
                  filter === label
                    ? 'bg-accent text-canvas'
                    : 'text-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {shown.length > 0 ? (
          <table className="w-full text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr>
                <th className="py-2.5 pl-4 pr-3 font-medium sm:pl-5">Client</th>
                <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Summary</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                  Promised<span className="hidden sm:inline"> (₹ / Date)</span>
                </th>
                <th className="hidden whitespace-nowrap px-3 py-2.5 font-medium sm:table-cell">Risk Flag</th>
                <th className="hidden py-2.5 pl-3 pr-5 font-medium sm:table-cell">Sentiment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((v, index) => (
                <Row
                  key={v.id}
                  visit={v}
                  index={index}
                  selected={v.id === selectedId}
                  isNew={v.id === newId}
                  onSelect={() => onSelect(v.id)}
                />
              ))}
            </tbody>
          </table>
        ) : loading ? (
          <div role="status" aria-label="Loading visits" className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-canvas" />
            ))}
          </div>
        ) : (
          <div className="animate-rise px-5 py-12 text-center text-muted">
            <div aria-hidden="true" className="mb-4 flex h-8 items-center justify-center gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${i * 140}ms` }}
                  className="h-full w-1 animate-bar rounded-full bg-accent/40"
                />
              ))}
            </div>
            {visits.length === 0
              ? 'No visits yet. The first recorded note will appear here.'
              : 'No visits match this search and filter.'}
          </div>
        )}
      </div>
    </section>
  )
}

/** Visits whose follow-up date is today or already past (is_due_today in CONTRACT.md). */
function DueToday({ visits, onSelect }) {
  return (
    <section
      aria-label="Promises due today"
      className="card mt-4 animate-rise overflow-hidden [animation-delay:150ms]"
    >
      <h2 className="flex items-center gap-2 px-4 py-3 text-sm font-semibold sm:px-5">
        <CalendarClock size={17} className="text-accent" />
        Promises Due Today
        <span className="rounded-md bg-accent/10 px-2 text-accent tabular-nums">{visits.length}</span>
      </h2>
      {visits.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted sm:px-5">Nothing due today.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {visits.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onSelect(v.id)}
                className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-canvas sm:px-5"
              >
                <Avatar name={v.client_name} className="h-10 w-10 text-sm" />
                <span className="min-w-0">
                  <span className="font-semibold">{v.client_name}</span>
                  <span className="block text-sm leading-snug text-muted">{v.visit_summary}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Row({ visit, index, selected, isNew, onSelect }) {
  const { payment_amount, payment_due_date } = visit.promised

  return (
    <tr
      onClick={onSelect}
      style={isNew ? undefined : { animationDelay: `${Math.min(index, 8) * 50}ms` }}
      className={`cursor-pointer align-top transition-colors ${
        selected ? 'bg-accent/10' : 'hover:bg-canvas'
      } ${isNew ? 'animate-arrive' : 'animate-rise'}`}
    >
      <td className="py-4 pl-4 pr-3 sm:pl-5 xl:w-[30%]">
        <div className="flex items-center gap-3">
          <Avatar name={visit.client_name} className="h-10 w-10 text-sm" />
          <div className="min-w-0">
            <button
              type="button"
              aria-pressed={selected}
              className="rounded text-left font-semibold leading-snug"
            >
              {visit.client_name}
            </button>
            {/* Fix 8: server-loaded visits carry no clock time, so show the
                follow-up date rather than "Time not recorded" on every row. */}
            <p className="text-sm text-muted">{visitWhen(visit)}</p>
          </div>
        </div>
        <p className="mt-2 text-sm leading-snug text-muted xl:hidden">{visit.visit_summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
          <SentimentBadge sentiment={visit.sentiment} />
          {visit.risk_alert && <RiskFlag reason={visit.risk_alert} />}
        </div>
      </td>
      <td className="hidden px-3 py-4 text-sm leading-snug text-muted xl:table-cell">
        {visit.visit_summary}
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-right">
        {payment_amount !== null ? (
          <span className="font-semibold tabular-nums">{formatINR(payment_amount)}</span>
        ) : (
          <span className="text-muted">No amount</span>
        )}
        {payment_due_date && (
          <span className="block text-sm text-muted">{formatDate(payment_due_date)}</span>
        )}
      </td>
      <td className="hidden whitespace-nowrap px-3 py-4 sm:table-cell">
        {visit.risk_alert ? (
          <RiskFlag reason={visit.risk_alert} />
        ) : (
          <span className="text-muted">None</span>
        )}
      </td>
      <td className="hidden py-4 pl-3 pr-5 sm:table-cell">
        <SentimentBadge sentiment={visit.sentiment} />
      </td>
    </tr>
  )
}

function RiskFlag({ reason }) {
  return (
    <span title={reason} className="inline-flex items-center gap-1.5 text-sm font-medium text-danger">
      <TriangleAlert size={15} />
      Risk
    </span>
  )
}
