import { useEffect, useRef, useState } from 'react'
import { AlertCircle, LoaderCircle, Mic, Play, Square, Upload } from 'lucide-react'
import { formatTimer } from '../format'
import Waves from './Waves'

const BAR_COUNT = 44
// Fix 5: hard cap on a single note. Long clips blow past Sarvam's sync endpoint
// and make the upload slow enough to time out, so stop recording ourselves.
const MAX_RECORDING_SECONDS = 90
// Start showing the countdown once this little time is left.
const WARN_REMAINING_SECONDS = 15
const AUDIO_EXTENSIONS = /\.(mp3|wav|webm|m4a|mp4|ogg)$/i

const MIC_ERRORS = {
  NotAllowedError:
    'Microphone access is blocked. Allow it in your browser’s site settings, or upload an audio file.',
  NotFoundError: 'No microphone found. Connect one, or upload an audio file.',
  NotReadableError: 'Another app is using the microphone. Close it and try again.',
}

/** Chrome and Firefox record webm; Safari records mp4. */
function pickMimeType() {
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) =>
    MediaRecorder.isTypeSupported(type)
  )
}

export default function VoiceRecorder({ busy, onAudio, onSample }) {
  const [recording, setRecording] = useState(false)
  const [starting, setStarting] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const sessionRef = useRef(null)
  const mountedRef = useRef(false)
  const barsRef = useRef(null)
  const fileRef = useRef(null)

  function releaseMic() {
    const session = sessionRef.current
    if (!session) return
    sessionRef.current = null
    cancelAnimationFrame(session.frame)
    clearInterval(session.timer)
    session.stream.getTracks().forEach((track) => track.stop())
    session.audioContext.close()
  }

  // Leaving the view mid-recording discards the note and frees the microphone.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      const recorder = sessionRef.current?.recorder
      if (recorder) recorder.onstop = null
      releaseMic()
    }
  }, [])

  /** Scrolls the microphone's real volume through the bars, newest on the right. */
  function drawLevels(session, analyser) {
    const samples = new Uint8Array(analyser.fftSize)
    const levels = new Array(BAR_COUNT).fill(0)
    let last = 0

    const draw = (now) => {
      session.frame = requestAnimationFrame(draw)
      if (now - last < 60) return
      last = now
      analyser.getByteTimeDomainData(samples)
      const sum = samples.reduce((total, s) => total + ((s - 128) / 128) ** 2, 0)
      levels.push(Math.min(1, Math.sqrt(sum / samples.length) * 5))
      levels.shift()
      const bars = barsRef.current?.children
      if (!bars) return
      levels.forEach((level, i) => {
        bars[i].style.transform = `scaleY(${Math.max(0.07, level)})`
      })
    }
    session.frame = requestAnimationFrame(draw)
  }

  async function start() {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('This browser cannot record audio. Upload an audio file instead.')
      return
    }

    setStarting(true)
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const audioContext = new AudioContext()
      const analyser = audioContext.createAnalyser()
      audioContext.createMediaStreamSource(stream).connect(analyser)

      const chunks = []
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data)
      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/webm'
        releaseMic()
        setRecording(false)
        const blob = new Blob(chunks, { type })
        if (blob.size === 0) {
          setError('Nothing was recorded. Please try again.')
          return
        }
        onAudio(blob, type.includes('mp4') ? 'visit-note.mp4' : 'visit-note.webm')
      }

      const startedAt = Date.now()
      const session = { stream, recorder, audioContext }
      session.timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)
        setSeconds(elapsed)
        // Fix 5: hard auto-stop at the cap.
        if (elapsed >= MAX_RECORDING_SECONDS) stop()
      }, 250)
      sessionRef.current = session
      recorder.start()
      drawLevels(session, analyser)
      setSeconds(0)
      setRecording(true)
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop())
      setError(MIC_ERRORS[err.name] ?? 'The microphone could not start. Upload an audio file instead.')
    } finally {
      setStarting(false)
    }
  }

  function stop() {
    const recorder = sessionRef.current?.recorder
    if (recorder?.state === 'recording') recorder.stop()
  }

  function upload(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('audio/') && !AUDIO_EXTENSIONS.test(file.name)) {
      setError('That is not an audio file. Choose an .mp3, .wav or .webm file.')
      return
    }
    setError('')
    onAudio(file, file.name)
  }

  function trySample() {
    setError('')
    onSample()
  }

  return (
    <section
      aria-label="Record a visit"
      className="stage relative flex h-full animate-rise flex-col overflow-hidden rounded-3xl border border-line px-5 pb-6 pt-8 text-center sm:px-8"
    >
      <h2 className="text-3xl font-bold leading-tight tracking-tight [text-wrap:balance] sm:text-[40px]">
        Bas bolo, report taiyaar
      </h2>
      <p className="mt-2 text-base text-[#B9CBD9]">
        {starting ? 'Allow microphone access to start' : 'Speak in Hindi, English or both'}
      </p>

      <div className="relative flex min-h-[236px] flex-1 items-center justify-center">
        {busy ? (
          <div role="status" className="flex flex-col items-center">
            <LoaderCircle size={48} strokeWidth={1.75} className="animate-spin text-accent" />
            <p className="mt-4 animate-pulse font-medium">
              Listening to Hinglish audio &amp; extracting report...
            </p>
          </div>
        ) : recording ? (
          <div className="flex w-full max-w-lg flex-col items-center">
            <p
              className="flex animate-pop items-center gap-3 font-display text-5xl font-bold tabular-nums tracking-tight"
              role="timer"
            >
              <span aria-hidden="true" className="h-3.5 w-3.5 animate-blink rounded-full bg-danger" />
              {formatTimer(seconds)}
            </p>
            {/* Fix 5: warn before the auto-stop rather than cutting off silently. */}
            {MAX_RECORDING_SECONDS - seconds <= WARN_REMAINING_SECONDS && (
              <p role="status" className="mt-2 text-sm font-medium text-danger">
                {Math.max(MAX_RECORDING_SECONDS - seconds, 0)}s left - recording stops automatically
              </p>
            )}
            <div
              ref={barsRef}
              aria-hidden="true"
              className="my-5 flex h-20 w-full items-center justify-between"
            >
              {Array.from({ length: BAR_COUNT }, (_, i) => (
                <span
                  key={i}
                  className="h-full w-1 rounded-full bg-gradient-to-t from-[#3F84B3] via-[#A5D2EA] to-[#3F84B3] sm:w-1.5"
                  style={{ transform: 'scaleY(0.07)' }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={stop}
              className="btn min-h-[52px] bg-accent px-8 text-base font-semibold text-canvas hover:bg-accent-dark"
            >
              <Square size={16} fill="currentColor" />
              Stop &amp; Analyze
            </button>
          </div>
        ) : (
          <>
            <Waves className="absolute -inset-x-5 top-1/2 h-40 w-[calc(100%+2.5rem)] -translate-y-[calc(50%+18px)] sm:-inset-x-8 sm:w-[calc(100%+4rem)]" />
            <button
              type="button"
              onClick={start}
              disabled={starting}
              className="group relative flex flex-col items-center rounded-3xl px-4 disabled:opacity-60"
            >
              <span className="relative flex h-28 w-28 items-center justify-center transition duration-200 group-hover:scale-105 group-active:scale-95">
                <span className="absolute inset-0 animate-ripple rounded-full bg-accent" />
                <span className="absolute inset-0 animate-ripple rounded-full bg-accent [animation-delay:1.3s]" />
                <span className="relative flex h-full w-full items-center justify-center rounded-full bg-gradient-to-b from-[#CBE8F8] to-[#69AED6] text-canvas shadow-[0_0_56px_rgb(105_174_214/0.65)]">
                  <Mic size={44} strokeWidth={1.75} />
                </span>
              </span>
              <span className="mt-4 text-lg font-semibold">Record Visit Note</span>
            </button>
          </>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mx-auto mb-4 flex max-w-lg animate-rise gap-2 rounded-2xl border border-danger/30 bg-canvas px-4 py-3 text-left text-sm"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0 animate-shake text-danger" />
          {error}
        </p>
      )}

      <div className={`mx-auto flex w-full max-w-sm gap-2 ${recording ? 'invisible' : ''}`}>
        <button
          type="button"
          onClick={trySample}
          aria-label="Try Sample Hinglish Note"
          disabled={busy || starting}
          className="btn flex-1 border border-white/15 bg-canvas/60 px-3 hover:bg-canvas"
        >
          <Play size={16} />
          Try Sample
        </button>
        <button
          type="button"
          onClick={() => fileRef.current.click()}
          disabled={busy || starting}
          title="Upload an .mp3, .wav or .webm file"
          className="btn flex-1 border border-white/15 bg-canvas/60 px-3 hover:bg-canvas"
        >
          <Upload size={16} />
          Upload Audio
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*,.mp3,.wav,.webm"
        onChange={upload}
        aria-label="Upload audio file"
        className="hidden"
      />
    </section>
  )
}
