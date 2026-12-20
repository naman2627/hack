import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'

export default function WhatsAppDraft({ draft, onChange, onSave, onCopied }) {
  const [copyState, setCopyState] = useState('idle')
  const textRef = useRef(null)

  // Grow the field with the message so nothing is hidden.
  useEffect(() => {
    const el = textRef.current
    const fit = () => {
      el.style.height = 'auto'
      // scrollHeight leaves out the 1px borders.
      el.style.height = `${el.scrollHeight + 2}px`
    }
    fit()
    document.fonts.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [draft])

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [copyState])

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft)
      setCopyState('copied')
      onCopied()
    } catch {
      textRef.current.select()
      setCopyState('failed')
    }
  }

  const empty = !draft.trim()

  return (
    <section className="border-t border-line px-5 py-5 sm:px-6">
      <label htmlFor="whatsapp-draft" className="section-title">
        WhatsApp Follow-Up Draft
      </label>
      <textarea
        id="whatsapp-draft"
        ref={textRef}
        value={draft}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onSave}
        rows={3}
        placeholder="Write a follow-up message"
        className="mt-2 block w-full resize-none overflow-hidden rounded-2xl border border-line bg-canvas px-3.5 py-3 text-base leading-normal placeholder:text-muted sm:text-[15px]"
      />

      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={empty ? undefined : `https://wa.me/?text=${encodeURIComponent(draft)}`}
          target="_blank"
          rel="noreferrer"
          aria-disabled={empty}
          className={`btn flex-1 whitespace-nowrap bg-success px-3 font-semibold text-canvas hover:bg-success-dark ${
            empty ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          <Send size={16} />
          Send on WhatsApp
        </a>
        <button type="button" onClick={copy} disabled={empty} className="btn-quiet flex-1 whitespace-nowrap px-3">
          {copyState === 'copied' ? <Check size={16} className="animate-pop" /> : <Copy size={16} />}
          <span aria-live="polite">
            {{ idle: 'Copy Message', copied: 'Copied!', failed: 'Press Ctrl/⌘ C' }[copyState]}
          </span>
        </button>
      </div>
    </section>
  )
}
