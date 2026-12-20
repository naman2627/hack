import { ShieldAlert, Store } from 'lucide-react'
import { formatINR, toDateKey } from '../format'
import { useCountUp } from '../useCountUp'

/** Headline numbers. `stacked` fits them in a column beside the recorder. */
export default function Stats({ visits, stacked }) {
  const payments = visits
    .filter((v) => v.promised.payment_amount)
    .sort((a, b) => b.promised.payment_amount - a.promised.payment_amount)
  const total = useCountUp(payments.reduce((sum, v) => sum + v.promised.payment_amount, 0))
  const visitCount = useCountUp(visits.filter((v) => !v.date || v.date === toDateKey()).length)
  const riskCount = useCountUp(visits.filter((v) => v.risk_alert !== null).length)
  const largest = payments[0]?.promised.payment_amount

  return (
    <dl
      className={`stagger grid grid-cols-2 gap-4 ${
        stacked ? 'lg:grid-rows-[1fr_auto]' : 'lg:grid-cols-4'
      }`}
    >
      <div className="col-span-2 flex min-w-0 flex-col rounded-3xl bg-[#A5D2EA] p-6 text-canvas">
        <dt className="font-medium">Total Payment Promises</dt>
        <dd className="mt-1 font-display text-5xl font-bold leading-tight tracking-tight tabular-nums">
          {formatINR(total)}
        </dd>
        <dd className="mt-auto pt-5">
          {payments.length === 0 ? (
            <p className="text-sm">Promised payments will show here, shop by shop.</p>
          ) : (
            <ul className="space-y-2.5">
              {payments.slice(0, 3).map((v) => (
                <li key={v.id} className="text-sm">
                  <div className="flex justify-between gap-3 font-medium">
                    <span className="truncate">{v.client_name}</span>
                    <span className="tabular-nums">{formatINR(v.promised.payment_amount)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-canvas/15">
                    <div
                      className="grow-bar h-full rounded-full bg-canvas"
                      style={{ width: `${(v.promised.payment_amount / largest) * 100}%` }}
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
    <div className="card flex flex-col justify-between gap-4 p-5">
      <dt className="flex items-start justify-between gap-2 text-sm font-medium text-muted">
        {label}
        <Icon size={20} strokeWidth={1.75} className={`shrink-0 ${alert ? 'text-danger' : 'text-accent'}`} />
      </dt>
      <dd
        className={`font-display text-5xl font-bold leading-none tracking-tight tabular-nums ${
          alert ? 'text-danger' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
