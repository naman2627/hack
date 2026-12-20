import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'

const VISIBLE_MS = 3000

/** Short messages that slide in at the bottom and leave on their own. */
export default function Toasts({ toasts, onRemove }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-30 flex flex-col items-center gap-2 sm:left-auto sm:right-6 sm:items-end"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  )
}

function Toast({ toast, onRemove }) {
  const [leaving, setLeaving] = useState(false)
  const Icon = toast.isError ? CircleAlert : CircleCheck

  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), toast.isError ? VISIBLE_MS * 2 : VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast.isError])

  return (
    <p
      onAnimationEnd={() => leaving && onRemove(toast.id)}
      className={`flex items-center gap-2.5 rounded-3xl px-4 py-3 text-sm font-medium text-canvas ${
        toast.isError ? 'bg-danger' : 'bg-ink'
      } ${
        leaving ? 'animate-toast-out' : 'animate-toast-in'
      }`}
    >
      <Icon size={17} className="shrink-0" />
      {toast.text}
    </p>
  )
}
