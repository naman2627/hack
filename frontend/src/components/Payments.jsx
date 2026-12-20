import { useState } from 'react'
import { Check, IndianRupee, Undo2 } from 'lucide-react'
import { formatDate, formatINR } from '../format'
import Avatar from './Avatar'

const EMPTY = {
  Pending: 'No pending payments.',
  Overdue: 'No overdue payments.',
  Cleared: 'Payments you mark as cleared will show here.',
}

const byDueDate = (a, b) =>
  (a.promised.payment_due_date ?? '9999').localeCompare(b.promised.payment_due_date ?? '9999')

/** Every promised payment, sorted into pending, overdue and cleared. */
export default function Payments({ visits, onSelect, onClear }) {
  const [tab, setTab] = useState('Pending')
  const groups = Object.fromEntries(
    Object.keys(EMPTY).map((status) => [
      status,
      visits.filter((v) => v.payment_status === status).sort(byDueDate),
    ])
  )
  const shown = groups[tab]

  return (
    <section
      aria-label="Payments"
      className="card mt-4 animate-rise overflow-hidden sm:[animation-delay:175ms]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line p-3 sm:px-5">
        <h2 className="hidden items-center gap-2 text-sm font-semibold sm:flex">
          <IndianRupee size={17} className="text-accent" />
          Payments
        </h2>
        <div role="group" aria-label="Payment status" className="flex w-full gap-1 sm:w-auto">
          {Object.keys(EMPTY).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={tab === status}
              onClick={() => setTab(status)}
              className={`min-h-10 flex-1 whitespace-nowrap rounded-full px-1 text-sm font-medium transition-colors sm:px-3 lg:min-h-9 ${
                tab === status ? 'bg-accent text-canvas' : 'text-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              {status} <span className="tabular-nums">{groups[status].length}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted sm:px-5 sm:py-4 sm:text-left">{EMPTY[tab]}</p>
      ) : (
        <ul className="divide-y divide-line lg:max-h-80 lg:overflow-y-auto">
          {shown.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => onSelect(v.id)}
                className="flex w-full min-w-0 items-center gap-3 rounded text-left sm:w-auto sm:flex-1"
              >
                <Avatar name={v.client_name} className="h-10 w-10 text-sm" />
                <span className="min-w-0">
                  <span className="block break-words font-semibold leading-snug sm:truncate">{v.client_name}</span>
                  <span className={`block text-sm ${tab === 'Overdue' ? 'text-danger' : 'text-muted'}`}>
                    {when(v)}
                  </span>
                </span>
              </button>
              <span className="mr-auto font-semibold tabular-nums min-[360px]:ml-[52px] sm:mx-0">
                {v.promised.payment_amount !== null ? (
                  formatINR(v.promised.payment_amount)
                ) : (
                  <span className="font-normal text-muted">No amount</span>
                )}
              </span>
              <ClearButton visit={v} onClear={onClear} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function when({ payment_status, payment_cleared_on, promised }) {
  if (payment_status === 'Cleared') return `Cleared ${formatDate(payment_cleared_on)}`
  return promised.payment_due_date ? `Due ${formatDate(promised.payment_due_date)}` : 'No due date'
}

/** "Mark Cleared", or "Undo" once it is. */
export function ClearButton({ visit, onClear }) {
  const cleared = visit.payment_status === 'Cleared'
  const Icon = cleared ? Undo2 : Check
  return (
    <button
      type="button"
      onClick={() => onClear(visit, !cleared)}
      aria-label={`${cleared ? 'Undo cleared payment' : 'Mark payment cleared'}: ${visit.client_name}`}
      className="btn-quiet min-h-10 shrink-0 whitespace-nowrap px-3.5 lg:min-h-9"
    >
      <Icon size={16} className={cleared ? '' : 'text-success'} />
      {cleared ? 'Undo' : 'Mark Cleared'}
    </button>
  )
}
