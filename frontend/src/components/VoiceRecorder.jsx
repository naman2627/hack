import { useEffect, useRef, useState } from 'react'
import { AlertCircle, LoaderCircle, Mic, Play, Square, Upload } from 'lucide-react'
import { formatTimer } from '../format'

const BAR_COUNT = 44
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

export default function VoiceRecorder({ wide, busy, onAudio, onSample }) {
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
      session.timer = setInterval(
        () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
        250
      )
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
      className="animate-rise rounded-2xl bg-brand-800 p-6 text-brand-50 sm:p-8"
    >
      {busy ? (
        <div role="status" className="flex min-h-[108px] items-center gap-4">
          <LoaderCircle size={40} strokeWidth={1.75} className="shrink-0 animate-spin text-brand-200" />
          <p className="animate-pulse text-base font-medium">
            Listening to Hinglish audio &amp; extracting report...
          </p>
        </div>
      ) : recording ? (
        <div
          className={`flex min-h-[108px] flex-col gap-6 ${
            wide ? 'lg:flex-row lg:items-center lg:gap-10' : ''
          }`}
        >
          <p
            className="flex animate-pop items-center gap-3 font-display text-5xl font-bold tabular-nums tracking-tight"
            role="timer"
          >
            <span aria-hidden="true" className="h-3.5 w-3.5 animate-blink rounded-full bg-[#FF8A70]" />
            {formatTimer(seconds)}
          </p>
          <div
            ref={barsRef}
            aria-hidden="true"
            className={`flex h-16 w-full items-center justify-between ${wide ? 'lg:w-auto lg:flex-1' : ''}`}
          >
            {Array.from({ length: BAR_COUNT }, (_, i) => (
              <span
                key={i}
                className="h-full w-1 rounded-full bg-brand-200"
                style={{ transform: 'scaleY(0.07)' }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={stop}
            className="btn min-h-[56px] bg-brand-200 px-7 text-base font-semibold text-ink hover:bg-brand-300"
          >
            <Square size={16} fill="currentColor" />
            Stop &amp; Analyze
          </button>
        </div>
      ) : (
        <div
          className={`flex min-h-[108px] flex-col gap-6 ${
            wide ? 'lg:flex-row lg:items-center lg:justify-between' : ''
          }`}
        >
          <div>
            <h2 className="text-3xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              Record a visit
            </h2>
            <p className="mt-2 text-base">
              {starting
                ? 'Allow microphone access to start'
                : 'Hindi, English ya dono. Jaise bolte ho, bolo.'}
            </p>
          </div>
          <div className={wide ? 'lg:w-[360px]' : ''}>
            <div className="relative">
              <span className="absolute inset-0 animate-ripple rounded-full bg-brand-200 [--ripple:1.07]" />
              <button
                type="button"
                onClick={start}
                disabled={starting}
                className="btn relative min-h-[56px] w-full bg-brand-200 text-base font-semibold text-ink hover:bg-brand-300"
              >
                <Mic size={21} />
                Record Visit Note
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={trySample}
                aria-label="Try Sample Hinglish Note"
                disabled={starting}
                className="btn flex-1 bg-brand-700 px-3 text-white hover:bg-brand-900"
              >
                <Play size={16} />
                Try Sample
              </button>
              <button
                type="button"
                onClick={() => fileRef.current.click()}
                disabled={starting}
                title="Upload an .mp3, .wav or .webm file"
                className="btn flex-1 bg-brand-700 px-3 text-white hover:bg-brand-900"
              >
                <Upload size={16} />
                Upload Audio
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="audio/*,.mp3,.wav,.webm"
        onChange={upload}
        aria-label="Upload audio file"
        className="hidden"
      />

      {error && (
        <p
          role="alert"
          className="mt-5 flex animate-rise gap-2 rounded-xl bg-paper px-4 py-3 text-sm text-ink"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0 animate-shake text-danger" />
          {error}
        </p>
      )}
    </section>
  )
}
