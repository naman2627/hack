import { ShieldAlert, Store } from 'lucide-react'
import { formatINR, toDateKey } from '../format'
import { useCountUp } from '../useCountUp'

/** Headline numbers. `stacked` fits them in a column beside the recorder. */
export default function Stats({ visits, stacked }) {
  const sum = (list) => list.reduce((total, v) => total + (v.promised.payment_amount ?? 0), 0)
  const promised = sum(visits)
  const total = useCountUp(promised)
  const visitCount = useCountUp(visits.filter((v) => !v.date || v.date === toDateKey()).length)
  const riskCount = useCountUp(visits.filter((v) => v.risk_alert !== null).length)
  const split = ['Cleared', 'Pending', 'Overdue'].map((status) => ({
    status,
    amount: sum(visits.filter((v) => v.payment_status === status)),
  }))

  return (
    <dl
      className={`stagger grid grid-cols-2 gap-3 sm:gap-4 ${
        stacked ? 'lg:grid-rows-[1fr_auto]' : 'lg:grid-cols-4'
      }`}
    >
      <div className="col-span-2 flex min-w-0 flex-col rounded-3xl bg-[#A5D2EA] p-5 sm:p-6 text-canvas">
        <dt className="font-medium">Total Payment Promises</dt>
        <dd className="mt-1 font-display text-[clamp(1.75rem,10vw,3rem)] font-bold leading-tight tracking-tight tabular-nums">
          {formatINR(total)}
        </dd>
        <dd className="mt-auto pt-5">
          {promised === 0 ? (
            <p className="text-sm">Cleared, pending and overdue payments will show here.</p>
          ) : (
            <ul className="space-y-2.5">
              {split.map(({ status, amount }) => (
                <li key={status} className="text-sm">
                  <div className="flex justify-between gap-3 font-medium">
                    <span>{status}</span>
                    <span className="tabular-nums">{formatINR(amount)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-canvas/15">
                    <div
                      className="grow-bar h-full rounded-full bg-canvas transition-[width] duration-500"
                      style={{ width: `${(amount / promised) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </div>

      <Count icon={Store} label="Total Visits Today" value={visitCount} />
      <Count icon={ShieldAlert} label="Active Risk Alerts" value={riskCount} alert={riskCount > 0} />
    </dl>
  )
}

function Count({ icon: Icon, label, value, alert = false }) {
  return (
    <div className="card flex flex-row-reverse items-center justify-end gap-3 px-4 py-3.5 sm:flex-col sm:items-stretch sm:justify-between sm:gap-4 sm:p-5">
      <dt className="flex items-start justify-between gap-2 text-[13px] font-medium leading-snug text-muted sm:text-sm">
        {label}
        <Icon size={20} strokeWidth={1.75} className={`hidden shrink-0 sm:block ${alert ? 'text-danger' : 'text-accent'}`} />
      </dt>
      <dd
        className={`font-display text-4xl font-bold leading-none tracking-tight tabular-nums sm:text-5xl ${
          alert ? 'text-danger' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
