import { ArrowLeft, CalendarDays, Check, IndianRupee, Package, TriangleAlert } from 'lucide-react'
import { formatDate, formatINR, visitTime } from '../format'
import Avatar from './Avatar'
import { ClearButton } from './Payments'
import PaymentBadge from './PaymentBadge'
import SentimentBadge from './SentimentBadge'
import WhatsAppDraft from './WhatsAppDraft'

export default function ReportCard({ visit, draft, onDraftChange, onDraftSave, done, onDoneChange, onClear, onCopied, onBack }) {
  if (!visit) {
    return (
      <section className="card animate-rise p-6 text-center text-muted">
        Record a note or choose a visit to see its report here.
      </section>
    )
  }

  const { order_items, payment_amount, payment_due_date } = visit.promised

  const toggleStep = (index) =>
    onDoneChange(done.includes(index) ? done.filter((i) => i !== index) : [...done, index])

  return (
    <article aria-label={`Visit report: ${visit.client_name}`} className="card animate-rise overflow-hidden">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-12 w-full items-center gap-2 border-b border-line px-5 text-sm font-medium text-accent sm:px-6 lg:hidden"
        >
          <ArrowLeft size={17} />
          Back to list
        </button>
      )}
      <header className="flex flex-col items-start justify-between gap-2 px-5 pb-4 pt-5 sm:flex-row sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <Avatar name={visit.client_name} className="h-12 w-12 text-base" />
          <div className="min-w-0">
            <h2 className="break-words text-xl font-bold leading-tight tracking-tight">{visit.client_name}</h2>
            <p className="mt-0.5 text-sm text-muted">
              Visited {visitTime(visit)}
            </p>
          </div>
        </div>
        <div className="shrink-0 pl-[62px] sm:pl-0 sm:pt-1">
          <SentimentBadge sentiment={visit.sentiment} />
        </div>
      </header>

      {visit.risk_alert && (
        <div className="flex gap-2.5 border-y border-danger/20 bg-danger/10 px-5 py-3 sm:px-6">
          <TriangleAlert size={17} className="mt-0.5 shrink-0 animate-shake text-danger" />
          <p className="font-medium leading-snug">
            <span className="sr-only">Risk alert: </span>
            {visit.risk_alert}
          </p>
        </div>
      )}

      <div className="stagger space-y-6 px-5 py-5 sm:px-6">
        <p className="leading-relaxed">{visit.visit_summary}</p>

        {visit.discussed.length > 0 && (
          <section>
            <h3 className="section-title">What Was Discussed</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 leading-snug text-ink marker:text-muted">
              {visit.discussed.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="section-title">What Was Promised</h3>
          <dl className="mt-3 divide-y divide-accent/10 rounded-2xl border border-accent/20 bg-accent/[0.07] px-3 py-1 sm:grid sm:grid-cols-3 sm:gap-2 sm:divide-y-0 sm:py-5 sm:text-center">
            <Promised icon={Package} label="Order" value={order_items} />
            <Promised
              icon={IndianRupee}
              label="Payment"
              value={payment_amount !== null ? formatINR(payment_amount) : null}
            />
            <Promised
              icon={CalendarDays}
              label="Due"
              value={payment_due_date ? formatDate(payment_due_date) : null}
            />
          </dl>
          {visit.payment_status && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span className="flex items-center gap-2 text-sm text-muted">
                Payment <PaymentBadge status={visit.payment_status} />
              </span>
              <ClearButton visit={visit} onClear={onClear} />
            </div>
          )}
        </section>

        {visit.next_steps.length > 0 && (
          <section>
            <h3 className="section-title">Next Steps</h3>
            <ul className="mt-1 divide-y divide-line">
              {visit.next_steps.map((step, index) => {
                const checked = done.includes(index)
                return (
                  <li key={index}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStep(index)}
                        className="peer sr-only"
                      />
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper ${
                          checked
                            ? 'border-accent bg-accent text-canvas'
                            : 'border-muted bg-canvas'
                        }`}
                      >
                        {checked && <Check size={14} strokeWidth={3} className="animate-pop" />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-1 sm:flex-row sm:items-center">
                        <span
                          className={`min-w-0 flex-1 leading-snug transition-colors ${
                            checked ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {step.action}
                        </span>
                        {step.due_date && (
                          <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
                            <CalendarDays size={13} />
                            {formatDate(step.due_date)}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {visit.missing_info.length > 0 && (
          <section>
            <h3 className="section-title">Missing Info</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {visit.missing_info.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-sm leading-snug"
                >
                  <TriangleAlert size={14} className="shrink-0 text-warning" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <WhatsAppDraft draft={draft} onChange={onDraftChange} onSave={onDraftSave} onCopied={onCopied} />
    </article>
  )
}

function Promised({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-center gap-3 py-2.5 sm:flex-col sm:gap-0 sm:py-0">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent sm:h-11 sm:w-11"
      >
        <Icon size={20} strokeWidth={1.5} />
      </span>
      <dt className="text-sm text-muted sm:mt-2 sm:text-[13px]">{label}</dt>
      <dd
        className={`min-w-0 flex-1 break-words text-right text-sm leading-snug sm:mt-0.5 sm:max-w-full sm:flex-none sm:text-center ${
          value ? 'font-semibold' : 'text-muted'
        }`}
      >
        {value ?? 'Not mentioned'}
      </dd>
    </div>
  )
}
