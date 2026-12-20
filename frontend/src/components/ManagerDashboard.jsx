import { useState } from 'react'
import { CalendarClock, IndianRupee, Search, ShieldAlert, Store, TriangleAlert } from 'lucide-react'
import { formatDate, formatINR } from '../format'
import { useCountUp } from '../useCountUp'
import SentimentBadge from './SentimentBadge'

const FILTERS = [
  { label: 'All', test: () => true },
  { label: 'At-Risk', test: (v) => v.sentiment === 'At-Risk' || v.risk_alert !== null },
  { label: 'Has Payment Promise', test: (v) => v.promised.payment_amount !== null },
]

export default function ManagerDashboard({ visits, loading, selectedId, newId, onSelect }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')

  const promisedTotal = visits.reduce((sum, v) => sum + (v.promised.payment_amount ?? 0), 0)
  const dueToday = visits.filter((v) => v.is_due_today)
  const riskCount = visits.filter((v) => v.risk_alert !== null).length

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
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-cream">
        <h1 className="text-3xl font-bold tracking-tight">Field visits</h1>
        <p className="font-medium">{today}</p>
      </div>

      <dl className="stagger mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1.5fr_1fr] sm:gap-4">
        <Kpi
          label="Total Visits Today"
          value={visits.length}
          icon={Store}
          tone="from-moss-light to-moss"
        />
        <Kpi
          label="Total Payment Promises"
          value={promisedTotal}
          format={formatINR}
          icon={IndianRupee}
          tone="from-soil-light to-soil"
          className="order-first col-span-2 sm:order-none sm:col-span-1"
        />
        <Kpi
          label="Active Risk Alerts"
          value={riskCount}
          icon={ShieldAlert}
          tone="from-clay-light to-clay"
        />
      </dl>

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
              className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-3 text-base placeholder:text-muted sm:text-sm"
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
                    ? 'bg-accent text-white'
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
                className="w-full px-4 py-3 text-left transition-colors hover:bg-canvas sm:px-5"
              >
                <span className="font-semibold">{v.client_name}</span>
                <span className="block text-sm leading-snug text-muted">{v.visit_summary}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Kpi({ label, value, icon: Icon, tone, format = String, className = '' }) {
  const counted = useCountUp(value)

  return (
    <div
      className={`flex flex-col items-center rounded-3xl bg-gradient-to-br px-3 pb-5 pt-5 text-center text-white shadow-[0_14px_28px_-12px_rgb(14_36_30/0.75)] transition duration-300 hover:-translate-y-1 ${tone} ${className}`}
    >
      <span
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-cream shadow-[0_6px_12px_-4px_rgb(0_0_0/0.5)]"
      >
        <Icon size={23} strokeWidth={1.75} />
      </span>
      <dt className="order-last mt-1.5 text-sm font-medium leading-snug">{label}</dt>
      <dd className="mt-3 font-display text-3xl font-bold leading-none tracking-tight tabular-nums">
        {format(counted)}
      </dd>
    </div>
  )
}

function Row({ visit, index, selected, isNew, onSelect }) {
  const { payment_amount, payment_due_date } = visit.promised

  return (
    <tr
      onClick={onSelect}
      style={isNew ? undefined : { animationDelay: `${Math.min(index, 8) * 50}ms` }}
      className={`cursor-pointer align-top transition-colors ${
        selected ? 'bg-sand/25' : 'hover:bg-canvas'
      } ${isNew ? 'animate-arrive' : 'animate-rise'}`}
    >
      <td className="py-3.5 pl-4 pr-3 sm:pl-5 xl:w-[23%]">
        <button
          type="button"
          aria-pressed={selected}
          className="rounded text-left font-semibold leading-snug"
        >
          {visit.client_name}
        </button>
        <p className="text-sm text-muted">{visit.timestamp ?? 'Time not recorded'}</p>
        <p className="mt-1 text-sm leading-snug text-muted xl:hidden">{visit.visit_summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
          <SentimentBadge sentiment={visit.sentiment} />
          {visit.risk_alert && <RiskFlag reason={visit.risk_alert} />}
        </div>
      </td>
      <td className="hidden px-3 py-3.5 text-sm leading-snug text-muted xl:table-cell">
        {visit.visit_summary}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right">
        {payment_amount !== null ? (
          <span className="font-semibold tabular-nums">{formatINR(payment_amount)}</span>
        ) : (
          <span className="text-muted">No amount</span>
        )}
        {payment_due_date && (
          <span className="block text-sm text-muted">{formatDate(payment_due_date)}</span>
        )}
      </td>
      <td className="hidden whitespace-nowrap px-3 py-3.5 sm:table-cell">
        {visit.risk_alert ? (
          <RiskFlag reason={visit.risk_alert} />
        ) : (
          <span className="text-muted">None</span>
        )}
      </td>
      <td className="hidden py-3.5 pl-3 pr-5 sm:table-cell">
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
