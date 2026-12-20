import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'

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

  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <p
      onAnimationEnd={() => leaving && onRemove(toast.id)}
      className={`flex items-center gap-2.5 rounded-full bg-brand-900 px-4 py-3 text-sm font-medium text-white ${
        leaving ? 'animate-toast-out' : 'animate-toast-in'
      }`}
    >
      <CircleCheck size={17} className="shrink-0 text-brand-200" />
      {toast.text}
    </p>
  )
}
