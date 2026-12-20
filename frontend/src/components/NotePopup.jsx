import { useEffect, useRef, useState } from 'react'
import { Check, Send, TriangleAlert, X } from 'lucide-react'
import { formatDate, formatINR } from '../format'

const BURST_COLORS = ['bg-accent', 'bg-accent/50', 'bg-line']

/**
 * Follows one voice note from start to finish in a single dialog.
 * popup.kind is 'busy', then 'ready' (with visit) or 'error' (with message).
 */
export default function NotePopup({ popup, onClose, onView, onRetry, onSample }) {
  const dialogRef = useRef(null)
  const afterCloseRef = useRef(onClose)
  const [closing, setClosing] = useState(false)
  const { kind } = popup

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  // A result that lands while the dialog is closing brings it back.
  useEffect(() => setClosing(false), [kind])

  // Play the exit animation first, then unmount.
  function close(after = onClose) {
    afterCloseRef.current = after
    setClosing(true)
  }

  function finish(event) {
    if (!closing || event.target !== dialogRef.current) return
    dialogRef.current.close()
    afterCloseRef.current()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="popup-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === dialogRef.current && close()}
      onAnimationEnd={finish}
      className={`popup w-[calc(100%-2rem)] max-w-sm overflow-x-hidden rounded-3xl border border-line bg-paper text-ink shadow-2xl ${
        closing ? 'popup-closing' : ''
      }`}
    >
      <div
        className={`relative flex h-36 items-end justify-center overflow-hidden bg-gradient-to-b to-transparent ${
          kind === 'error' ? 'from-danger/25' : 'from-accent/30'
        }`}
      >
        {kind === 'busy' && <SoundBars />}
        {kind === 'ready' && (
          <>
            <Burst />
            <span className="relative flex h-16 w-16 animate-pop items-center justify-center rounded-full bg-accent text-canvas">
              <Check size={34} strokeWidth={3} className="draw-check" />
            </span>
          </>
        )}
        {kind === 'error' && (
          <span className="flex h-16 w-16 animate-pop items-center justify-center rounded-full bg-danger text-canvas">
            <TriangleAlert size={30} className="animate-shake" />
          </span>
        )}
        <button
          type="button"
          onClick={() => close()}
          aria-label="Close"
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-canvas hover:text-ink"
        >
          <X size={18} />
        </button>
      </div>

      <div key={kind} className="stagger p-6 text-center">
        {kind === 'busy' && (
          <div role="status">
            <Title>Analyzing your note</Title>
            <p className="mt-1 text-muted">Listening to Hinglish audio &amp; extracting report...</p>
          </div>
        )}
        {kind === 'ready' && <Ready visit={popup.visit} onView={() => close(onView)} />}
        {kind === 'error' && (
          <>
            <div role="alert">
              <Title>Note not analyzed</Title>
              <p className="mt-1 text-muted">{popup.message}</p>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={onSample} className="btn-quiet flex-1 px-3">
                Use Sample
              </button>
              <button
                type="button"
                autoFocus
                onClick={onRetry}
                className="btn flex-1 bg-accent px-3 text-canvas hover:bg-accent-dark"
              >
                Try Again
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

function Title({ children }) {
  return (
    <h2 id="popup-title" className="text-xl font-semibold tracking-tight">
      {children}
    </h2>
  )
}

function Ready({ visit, onView }) {
  const { order_items, payment_amount, payment_due_date } = visit.promised
  const facts = [
    ['Order', order_items],
    ['Payment', payment_amount !== null ? formatINR(payment_amount) : null],
    ['Due', payment_due_date ? formatDate(payment_due_date) : null],
  ].filter(([, value]) => value)

  return (
    <>
      <div>
        <Title>Report ready</Title>
        <p className="mt-1 text-muted">{visit.client_name}</p>
      </div>

      {visit.is_canned && (
        <p className="mt-4 rounded-2xl border border-line bg-canvas px-3 py-2.5 text-sm">
          Sample report: the backend has no speech key, so your audio was not transcribed.
        </p>
      )}

      {facts.length > 0 && (
        <dl className="mt-5 divide-y divide-line border-y border-line text-left">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {visit.risk_alert && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-danger/10 px-3 py-2.5 text-left text-sm">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 animate-shake text-danger" />
          {visit.risk_alert}
        </p>
      )}

      <div className="mt-5 space-y-2">
        <button
          type="button"
          autoFocus
          onClick={onView}
          className="btn w-full bg-accent text-canvas hover:bg-accent-dark"
        >
          View Report
        </button>
        {visit.whatsapp_draft && (
          <a
            href={`https://wa.me/?text=${encodeURIComponent(visit.whatsapp_draft)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-quiet w-full"
          >
            <Send size={16} className="text-success" />
            Send Follow-Up
          </a>
        )}
      </div>
    </>
  )
}

function SoundBars() {
  return (
    <div aria-hidden="true" className="flex h-14 items-center gap-1.5">
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          style={{ animationDelay: `${(i * 270) % 1000}ms`, animationDuration: '0.9s' }}
          className="h-full w-1.5 animate-bar rounded-full bg-accent"
        />
      ))}
    </div>
  )
}

function Burst() {
  return (
    <div aria-hidden="true" className="burst">
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          style={{ '--angle': `${i * 20}deg`, '--reach': `${i % 2 ? 62 : 84}px` }}
          className={BURST_COLORS[i % BURST_COLORS.length]}
        />
      ))}
    </div>
  )
}
