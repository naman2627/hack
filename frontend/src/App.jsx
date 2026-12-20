import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CircleAlert } from 'lucide-react'
import {
  getMode,
  getVisits,
  OfflineError,
  processAudio,
  processSample,
  simulateVisit,
  updateVisit,
} from './api'
import Navbar from './components/Navbar'
import VoiceRecorder from './components/VoiceRecorder'
import ReportCard from './components/ReportCard'
import ManagerDashboard from './components/ManagerDashboard'
import NotePopup from './components/NotePopup'
import Stats from './components/Stats'
import Toasts from './components/Toasts'
import { toDateKey } from './format'

const isDesktop = () => window.matchMedia('(min-width: 1024px)').matches

export default function App({ email, onLogOut }) {
  const [view, setView] = useState(() => (isDesktop() ? 'split' : 'rep'))
  const [status, setStatus] = useState('checking')
  const [visits, setVisits] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [newId, setNewId] = useState(null)
  // Below desktop, the manager's report takes the place of the dashboard.
  const [reportOpen, setReportOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  // Rep edits, shown at once and then saved. Kept per visit so switching rows never loses them.
  const [drafts, setDrafts] = useState({})
  const [doneSteps, setDoneSteps] = useState({})
  const [popup, setPopup] = useState(null)
  const [toasts, setToasts] = useState([])
  const toastId = useRef(0)
  const reportRef = useRef(null)
  const listScroll = useRef(0)
  const saving = useRef(Promise.resolve())

  const notify = (text, isError = false) =>
    setToasts((list) => [...list.slice(-2), { id: ++toastId.current, text, isError }])

  const connect = useCallback(async () => {
    try {
      const [list, mode] = await Promise.all([getVisits(), getMode()])
      // Visits added this session stay on top of the server's list.
      setVisits((local) => [...local, ...list.filter((v) => !local.some((l) => l.id === v.id))])
      setSelectedId((id) => id ?? list[0]?.id ?? null)
      setStatus(mode)
      setLoadError('')
    } catch (err) {
      setStatus('offline')
      setLoadError(err instanceof OfflineError ? '' : err.message)
    }
  }, [])

  useEffect(() => {
    connect()
  }, [connect])

  // Pick the backend up quietly if it was started after the page opened.
  useEffect(() => {
    if (status !== 'offline') return
    window.addEventListener('focus', connect)
    return () => window.removeEventListener('focus', connect)
  }, [status, connect])

  // The phone's own back button closes the report instead of leaving the app.
  useEffect(() => {
    const close = () => setReportOpen(false)
    window.addEventListener('popstate', close)
    return () => window.removeEventListener('popstate', close)
  }, [])

  // Open the report at its top, and return to the same place in the list.
  useLayoutEffect(() => {
    if (!isDesktop()) window.scrollTo(0, reportOpen ? 0 : listScroll.current)
  }, [reportOpen])

  function revealReport() {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() =>
      reportRef.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
    )
  }

  async function analyze(getVisit) {
    setBusy(true)
    setPopup({ kind: 'busy' })
    try {
      const visit = await getVisit()
      setVisits((list) => [visit, ...list.filter((v) => v.id !== visit.id)])
      setSelectedId(visit.id)
      setNewId(visit.id)
      setPopup({ kind: 'ready', visit })
    } catch (err) {
      // Keep the way to fetch it, so "Try Again" re-sends the same recording.
      setPopup({ kind: 'error', message: err.message, retry: () => analyze(getVisit) })
    } finally {
      setBusy(false)
    }
  }

  // The sample must work on stage even with no backend, so offline it is simulated.
  const analyzeSample = () =>
    analyze(async () => {
      try {
        const visit = await processSample()
        if (status === 'offline') connect()
        return visit
      } catch (err) {
        if (!(err instanceof OfflineError)) throw err
        setStatus('offline')
        return simulateVisit()
      }
    })

  const analyzeAudio = (blob, filename) =>
    analyze(async () => {
      try {
        const visit = await processAudio(blob, filename)
        // The backend may have come back, or restarted with different keys.
        const mode = await getMode().catch(() => status)
        if (status === 'offline') connect()
        else setStatus(mode)
        return { ...visit, is_canned: mode === 'mock' }
      } catch (err) {
        if (!(err instanceof OfflineError)) throw err
        setStatus('offline')
        throw new Error('The backend is offline. Start it, then try again to send the same note.')
      }
    })

  function changeView(next) {
    setView(next)
    setReportOpen(false)
    listScroll.current = 0
    window.scrollTo(0, 0)
  }

  function selectVisit(id) {
    setSelectedId(id)
    if (isDesktop()) return
    listScroll.current = window.scrollY
    window.history.pushState(null, '')
    setReportOpen(true)
  }

  /** Saves edits one after another, so a slow early save cannot overwrite a later one. */
  function save(visit, changes, { done, undo } = {}) {
    if (visit.is_local) return
    saving.current = saving.current.then(async () => {
      try {
        const saved = await updateVisit(visit.id, changes)
        setVisits((list) => list.map((v) => (v.id === saved.id ? { ...v, ...saved } : v)))
        done?.()
      } catch (err) {
        undo?.()
        notify(err instanceof OfflineError ? 'Not saved. Check your connection.' : err.message, true)
      }
    })
  }

  function changeCleared(visit, cleared) {
    const done = () => notify(cleared ? 'Payment cleared' : 'Payment marked as not cleared')
    if (!visit.is_local) {
      save(visit, { payment_cleared: cleared }, { done })
      return
    }
    const changes = {
      payment_status: cleared ? 'Cleared' : 'Pending',
      payment_cleared_on: cleared ? toDateKey() : null,
    }
    setVisits((list) => list.map((v) => (v.id === visit.id ? { ...v, ...changes } : v)))
    done()
  }

  function saveDraft() {
    const draft = drafts[selected.id]
    if (draft !== undefined && draft !== selected.whatsapp_draft) {
      save(selected, { whatsapp_draft: draft })
    }
  }

  function changeDone(done) {
    const { id } = selected
    const before = doneSteps[id] ?? selected.done_steps
    setDoneSteps((all) => ({ ...all, [id]: done }))
    save(selected, { done_steps: done }, {
      undo: () => setDoneSteps((all) => ({ ...all, [id]: before })),
    })
    if (done.length < before.length) return
    notify(done.length === selected.next_steps.length ? 'All next steps done' : 'Step completed')
  }

  const selected = visits.find((v) => v.id === selectedId) ?? null

  const recorder = (
    <VoiceRecorder
      busy={busy}
      onAudio={analyzeAudio}
      onSample={analyzeSample}
    />
  )

  const report = (
    <div ref={reportRef} className="scroll-mt-32 sm:scroll-mt-24">
      <ReportCard
        key={selected?.id}
        visit={selected}
        draft={drafts[selected?.id] ?? selected?.whatsapp_draft ?? ''}
        onDraftChange={(text) => setDrafts((all) => ({ ...all, [selected.id]: text }))}
        onDraftSave={saveDraft}
        done={doneSteps[selected?.id] ?? selected?.done_steps ?? []}
        onDoneChange={changeDone}
        onClear={changeCleared}
        onCopied={() => notify('Message copied')}
        onBack={view !== 'rep' && reportOpen ? () => window.history.back() : undefined}
      />
    </div>
  )

  const listOnly = reportOpen ? 'hidden lg:block' : ''
  const reportOnly = reportOpen ? '' : 'hidden lg:block'

  const dashboard = (
    <ManagerDashboard
      visits={visits}
      loading={status === 'checking' && visits.length === 0}
      selectedId={selectedId}
      newId={newId}
      onSelect={selectVisit}
      onClear={changeCleared}
    />
  )

  return (
    <div className="min-h-screen">
      <Navbar view={view} onViewChange={changeView} email={email} onLogOut={onLogOut} />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
        {loadError && (
          <div
            role="alert"
            className="mb-6 flex animate-rise flex-wrap items-center gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3"
          >
            <CircleAlert size={18} className="shrink-0 text-danger" />
            <p className="min-w-0 flex-1">{loadError}</p>
            <button type="button" onClick={connect} className="btn-quiet min-h-9">
              Try Again
            </button>
          </div>
        )}

        {view === 'split' && (
          <div className="mb-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] xl:gap-6">
            {recorder}
            <Stats visits={visits} stacked />
          </div>
        )}

        {view === 'manager' && (
          <div className={`mb-7 sm:mb-10 ${listOnly}`}>
            <Stats visits={visits} />
          </div>
        )}

        {view === 'rep' && (
          <div className="mx-auto max-w-md space-y-6">
            {recorder}
            {report}
          </div>
        )}

        {view !== 'rep' && (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:gap-8">
            <div className={`min-w-0 ${listOnly}`}>{dashboard}</div>
            <div className={`min-w-0 ${reportOnly}`}>{report}</div>
          </div>
        )}
      </main>

      {popup && (
        <NotePopup
          popup={popup}
          onRetry={popup.retry}
          onSample={analyzeSample}
          onClose={() => setPopup(null)}
          onView={() => {
            setPopup(null)
            revealReport()
          }}
        />
      )}
      <Toasts
        toasts={toasts}
        onRemove={(id) => setToasts((list) => list.filter((t) => t.id !== id))}
      />
    </div>
  )
}
