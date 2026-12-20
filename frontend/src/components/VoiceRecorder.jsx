import { useEffect, useRef, useState } from 'react'
import { AlertCircle, LoaderCircle, Mic, Play, Square, Upload } from 'lucide-react'
import { formatTimer } from '../format'
import Foliage from './Foliage'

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
      className={`relative animate-rise overflow-hidden rounded-3xl bg-pine-light text-cream shadow-[0_18px_40px_-16px_rgb(14_36_30/0.7)] ${
        wide ? 'lg:bg-gradient-to-br lg:from-[#4F8C76] lg:to-[#235244]' : ''
      }`}
    >
      <Foliage
        className={`absolute inset-x-0 top-0 h-60 w-full ${
          wide ? 'lg:left-auto lg:h-full lg:w-[62%]' : ''
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-60 bg-gradient-to-b from-transparent from-50% to-pine-light ${
          wide ? 'lg:hidden' : ''
        }`}
      />

      <div
        className={`relative flex flex-col justify-center px-6 pb-7 pt-60 ${
          wide ? 'lg:min-h-[380px] lg:w-[47%] lg:px-12 lg:py-10' : ''
        }`}
      >
        {busy ? (
          <div role="status" className="flex items-center gap-4">
            <LoaderCircle size={40} strokeWidth={1.75} className="shrink-0 animate-spin text-sand" />
            <p className="animate-pulse text-base font-medium">
              Listening to Hinglish audio &amp; extracting report...
            </p>
          </div>
        ) : recording ? (
          <>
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
              className="my-6 flex h-16 w-full max-w-sm items-center justify-between"
            >
              {Array.from({ length: BAR_COUNT }, (_, i) => (
                <span
                  key={i}
                  className="h-full w-1 rounded-full bg-sand"
                  style={{ transform: 'scaleY(0.07)' }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={stop}
              className="btn min-h-[52px] w-full max-w-sm bg-sand text-base font-semibold text-ink hover:bg-sand-dark"
            >
              <Square size={16} fill="currentColor" />
              Stop &amp; Analyze
            </button>
          </>
        ) : (
          <>
            <h2 className="text-4xl font-bold leading-[1.1] tracking-tight [text-wrap:balance] xl:text-5xl">
              Speak your visit, get the report
            </h2>
            <p className="mt-3 text-base">
              {starting
                ? 'Allow microphone access to start'
                : 'Hindi, English ya dono. Jaise bolte ho, bolo.'}
            </p>
            <div className="relative mt-6 self-start">
              <span className="absolute inset-0 animate-ripple rounded-full bg-sand [--ripple:1.18]" />
              <button
                type="button"
                onClick={start}
                disabled={starting}
                className="btn relative min-h-[56px] bg-sand px-7 text-base font-semibold text-ink shadow-[0_8px_18px_-6px_rgb(14_36_30/0.7)] hover:bg-sand-dark"
              >
                <Mic size={21} />
                Record Visit Note
              </button>
            </div>
          </>
        )}

        {error && (
          <p
            role="alert"
            className="mt-5 flex max-w-md animate-rise gap-2 rounded-2xl bg-paper px-4 py-3 text-sm text-ink"
          >
            <AlertCircle size={17} className="mt-0.5 shrink-0 animate-shake text-danger" />
            {error}
          </p>
        )}

        {!recording && (
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={trySample}
              disabled={busy || starting}
              className="btn bg-pine/70 text-cream hover:bg-pine"
            >
              <Play size={16} />
              Try Sample Hinglish Note
            </button>
            <button
              type="button"
              onClick={() => fileRef.current.click()}
              disabled={busy || starting}
              title="Upload an .mp3, .wav or .webm file"
              className="btn bg-pine/70 text-cream hover:bg-pine"
            >
              <Upload size={16} />
              Upload Audio
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*,.mp3,.wav,.webm"
              onChange={upload}
              aria-label="Upload audio file"
              className="hidden"
            />
          </div>
        )}
      </div>
    </section>
  )
}
