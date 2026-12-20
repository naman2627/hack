import { useLayoutEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'

const VIEWS = [
  { id: 'split', label: 'Split View', className: 'hidden lg:block' },
  { id: 'rep', label: 'Rep Mobile View', className: '' },
  { id: 'manager', label: 'Manager Dashboard', className: '' },
]

export default function Navbar({ view, onViewChange, email, onLogOut }) {
  const navRef = useRef(null)
  const [thumb, setThumb] = useState(null)

  // The thumb slides to whichever view is active.
  useLayoutEffect(() => {
    const nav = navRef.current
    const measure = () => {
      const active = nav.querySelector('[aria-pressed=true]')
      setThumb({ left: active.offsetLeft, width: active.offsetWidth })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [view])

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-6">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <p className="font-display text-xl font-bold leading-none tracking-tight">VoiceCRM</p>
        </div>

        <nav
          ref={navRef}
          aria-label="View"
          className="relative order-last flex w-full rounded-full border border-line bg-paper p-1 sm:order-none sm:w-auto"
        >
          {thumb && (
            <span
              aria-hidden="true"
              style={thumb}
              className="absolute inset-y-1 rounded-full bg-accent transition-[left,width] duration-300 ease-out"
            />
          )}
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => onViewChange(v.id)}
              className={`${v.className} relative min-h-10 flex-1 whitespace-nowrap rounded-full px-1 sm:px-3 lg:min-h-9 text-sm font-medium transition-colors lg:px-4 ${
                view === v.id
                  ? 'text-canvas'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {v.label}
            </button>
          ))}
        </nav>

        {onLogOut && (
          <div className="flex min-w-0 items-center justify-end gap-3">
            <span className="hidden truncate text-sm text-muted xl:block">{email}</span>
            <button
              type="button"
              onClick={onLogOut}
              className="btn-quiet min-h-10 shrink-0 lg:min-h-9 px-3.5"
            >
              <LogOut size={16} />
              Log Out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
