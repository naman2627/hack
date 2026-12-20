import { useCallback, useEffect, useRef, useState } from 'react'
import { getMode, getVisits, OfflineError, processAudio, processSample, simulateVisit } from './api'
import Navbar from './components/Navbar'
import VoiceRecorder from './components/VoiceRecorder'
import ReportCard from './components/ReportCard'
import ManagerDashboard from './components/ManagerDashboard'
import NotePopup from './components/NotePopup'
import Stats from './components/Stats'
import Toasts from './components/Toasts'

const isDesktop = () => window.matchMedia('(min-width: 1024px)').matches

export default function App() {
  const [view, setView] = useState(() => (isDesktop() ? 'split' : 'rep'))
  const [status, setStatus] = useState('checking')
  const [visits, setVisits] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [newId, setNewId] = useState(null)
  const [busy, setBusy] = useState(false)
  // Rep edits, kept per visit so switching rows never loses them.
  const [drafts, setDrafts] = useState({})
  const [doneSteps, setDoneSteps] = useState({})
  const [popup, setPopup] = useState(null)
  const [toasts, setToasts] = useState([])
  const toastId = useRef(0)
  const reportRef = useRef(null)

  const notify = (text) =>
    setToasts((list) => [...list.slice(-2), { id: ++toastId.current, text }])

  const connect = useCallback(async () => {
    try {
      const [list, mode] = await Promise.all([getVisits(), getMode()])
      // Visits added this session stay on top of the server's list.
      setVisits((local) => [...local, ...list.filter((v) => !local.some((l) => l.id === v.id))])
      setSelectedId((id) => id ?? list[0]?.id ?? null)
      setStatus(mode)
    } catch {
      setStatus('offline')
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
        // Fix 6: this runs right after an upload that may have taken 90s on a
        // cold-started host, so give it room rather than the default timeout.
        const mode = await getMode(60000).catch(() => status)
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
    window.scrollTo(0, 0)
  }

  function selectVisit(id) {
    setSelectedId(id)
    // Below desktop the panels stack, so bring the report to the reader.
    if (!isDesktop()) revealReport()
  }

  function changeDone(done) {
    const before = doneSteps[selected.id] ?? []
    setDoneSteps((all) => ({ ...all, [selected.id]: done }))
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
    <div ref={reportRef} className="scroll-mt-32 lg:scroll-mt-24">
      <ReportCard
        key={selected?.id}
        visit={selected}
        draft={drafts[selected?.id] ?? selected?.whatsapp_draft ?? ''}
        onDraftChange={(text) => setDrafts((all) => ({ ...all, [selected.id]: text }))}
        done={doneSteps[selected?.id] ?? []}
        onDoneChange={changeDone}
        onCopied={() => notify('Message copied')}
      />
    </div>
  )

  const dashboard = (
    <ManagerDashboard
      visits={visits}
      loading={status === 'checking' && visits.length === 0}
      selectedId={selectedId}
      newId={newId}
      onSelect={selectVisit}
    />
  )

  return (
    <div className="min-h-screen">
      <Navbar view={view} onViewChange={changeView} />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
        {view === 'split' && (
          <div className="mb-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] xl:gap-6">
            {recorder}
            <Stats visits={visits} stacked />
          </div>
        )}

        {view === 'manager' && (
          <div className="mb-10">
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
            <div className="min-w-0">{dashboard}</div>
            <div className="min-w-0">{report}</div>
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
