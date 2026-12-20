import { useLayoutEffect, useRef, useState } from 'react'

const VIEWS = [
  { id: 'split', label: 'Split View', className: 'hidden lg:block' },
  { id: 'rep', label: 'Rep Mobile View', className: '' },
  { id: 'manager', label: 'Manager Dashboard', className: '' },
]

export default function Navbar({ view, onViewChange }) {
  const navRef = useRef(null)
  const [thumb, setThumb] = useState(null)

  // The light thumb slides to whichever view is active.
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
    <header className="sticky top-0 z-20 bg-brand-900 text-brand-50">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-9 w-9 rounded-xl bg-brand-50 p-1" />
          <p className="font-display text-xl font-bold leading-none tracking-tight">VoiceCRM</p>
        </div>

        <nav
          ref={navRef}
          aria-label="View"
          className="relative order-last flex w-full rounded-full bg-white/10 p-1 lg:order-none lg:w-auto"
        >
          {thumb && (
            <span
              aria-hidden="true"
              style={thumb}
              className="absolute inset-y-1 rounded-full bg-brand-200 transition-[left,width] duration-300 ease-out"
            />
          )}
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => onViewChange(v.id)}
              className={`${v.className} relative min-h-9 flex-1 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors lg:px-4 ${
                view === v.id
                  ? 'text-ink'
                  : 'text-brand-50/85 hover:text-brand-50'
              }`}
            >
              {v.label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  )
}
