import { useState } from 'react'
import { CalendarClock, Search, TriangleAlert } from 'lucide-react'
import { formatDate, formatINR, visitTime } from '../format'
import Avatar from './Avatar'
import PaymentBadge from './PaymentBadge'
import Payments from './Payments'
import SentimentBadge from './SentimentBadge'

const FILTERS = [
  { label: 'All', test: () => true },
  { label: 'At-Risk', test: (v) => v.sentiment === 'At-Risk' || v.risk_alert !== null },
  { label: 'Has Payment Promise', test: (v) => v.promised.payment_amount !== null },
]

/** Phones show one of these at a time. Wider screens show all three. */
const SECTIONS = [
  { id: 'payments', label: 'Payments', count: (v) => v.payment_status && v.payment_status !== 'Cleared' },
  { id: 'due', label: 'Due Today', count: (v) => v.is_due_today },
  { id: 'visits', label: 'Visits', count: () => true },
]

export default function ManagerDashboard({ visits, loading, selectedId, newId, onSelect, onClear }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [section, setSection] = useState('payments')
  const only = (id) => (section === id ? '' : 'hidden sm:block')

  const dueToday = visits.filter((v) => v.is_due_today)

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
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Field visits</h1>
        <p className="text-sm text-muted sm:text-[15px]">{today}</p>
      </div>

      <div role="group" aria-label="Section" className="mt-3 flex border-b border-line sm:hidden">
        {SECTIONS.map(({ id, label, count }) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={`-mb-px min-h-12 flex-auto whitespace-nowrap border-b-2 text-sm font-semibold transition-colors ${
              section === id ? 'border-accent text-ink' : 'border-transparent text-muted'
            }`}
          >
            {label}{' '}
            <span className={`tabular-nums ${section === id ? 'text-accent' : ''}`}>
              {visits.filter(count).length}
            </span>
          </button>
        ))}
      </div>

      {!loading && (
        <>
          <div className={only('due')}>
            <DueToday visits={dueToday} onSelect={onSelect} />
          </div>
          <div className={only('payments')}>
            <Payments visits={visits} onSelect={onSelect} onClear={onClear} />
          </div>
        </>
      )}

      <div
        className={`card mt-4 animate-rise overflow-hidden sm:[animation-delay:200ms] ${only('visits')}`}
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 sm:p-4">
          <div className="relative w-full sm:w-auto sm:min-w-[220px] sm:flex-1">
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
              className="h-11 w-full rounded-full border border-line bg-canvas pl-10 pr-3 text-base placeholder:text-muted lg:text-sm"
            />
          </div>
          <div role="group" aria-label="Filter visits" className="flex w-full justify-between sm:w-auto sm:gap-1">
            {FILTERS.map(({ label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={filter === label}
                onClick={() => setFilter(label)}
                className={`min-h-10 whitespace-nowrap rounded-full px-2.5 text-sm font-medium transition-colors min-[360px]:px-3.5 lg:min-h-9 ${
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
          <table className="block w-full text-left sm:table">
            <thead className="hidden border-b border-line text-sm text-muted sm:table-header-group">
              <tr>
                <th className="py-2.5 pl-5 pr-3 font-medium">Client</th>
                <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Summary</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                  Promised (₹ / Date)
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">Risk Flag</th>
                <th className="py-2.5 pl-3 pr-5 font-medium">Sentiment</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-line sm:table-row-group">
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
      className="card mt-4 animate-rise overflow-hidden sm:[animation-delay:150ms]"
    >
      <h2 className="hidden items-center gap-2 px-5 py-3 text-sm font-semibold sm:flex">
        <CalendarClock size={17} className="text-accent" />
        Promises Due Today
        <span className="rounded-md bg-accent/10 px-2 text-accent tabular-nums">{visits.length}</span>
      </h2>
      {visits.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted sm:px-5 sm:pb-4 sm:pt-0 sm:text-left">
          Nothing due today.
        </p>
      ) : (
        <ul className="divide-y divide-line border-line sm:border-t">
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

/** A table row, or on phones a card with the summary across its full width. */
function Row({ visit, index, selected, isNew, onSelect }) {
  const { payment_amount, payment_due_date } = visit.promised

  return (
    <tr
      onClick={onSelect}
      style={isNew ? undefined : { animationDelay: `${Math.min(index, 8) * 50}ms` }}
      className={`grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-4 align-top transition-colors sm:table-row ${
        selected ? 'lg:bg-accent/10' : 'hover:bg-canvas'
      } ${isNew ? 'animate-arrive' : 'animate-rise'}`}
    >
      <td className="sm:py-4 sm:pl-5 sm:pr-3 xl:w-[30%]">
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
            <p className="text-sm text-muted">{visitTime(visit)}</p>
          </div>
        </div>
        <p className="mt-2 hidden text-sm leading-snug text-muted sm:block xl:hidden">{visit.visit_summary}</p>
      </td>
      <td className="order-last col-span-2 mt-2.5 text-sm leading-snug text-muted sm:hidden xl:table-cell xl:px-3 xl:py-4">
        {visit.visit_summary}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:hidden">
          <SentimentBadge sentiment={visit.sentiment} />
          {visit.risk_alert && <RiskFlag reason={visit.risk_alert} />}
        </div>
      </td>
      <td className="whitespace-nowrap text-right sm:px-3 sm:py-4">
        {payment_amount !== null ? (
          <span className="font-semibold tabular-nums">{formatINR(payment_amount)}</span>
        ) : (
          <span className="text-muted">No amount</span>
        )}
        {payment_due_date && (
          <span className="block text-sm text-muted">{formatDate(payment_due_date)}</span>
        )}
        {visit.payment_status && (
          <span className="mt-1 block">
            <PaymentBadge status={visit.payment_status} />
          </span>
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
