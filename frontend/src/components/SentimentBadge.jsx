const STYLES = {
  Positive: 'bg-success/15 text-success',
  Neutral: 'bg-ink/10 text-ink',
  'At-Risk': 'bg-danger/15 text-danger',
}

/** The current backend does not rate sentiment, so null is a real state. */
export default function SentimentBadge({ sentiment }) {
  if (!STYLES[sentiment]) return <span className="text-sm text-muted">Not rated</span>
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold leading-none ${STYLES[sentiment]}`}
    >
      {sentiment}
    </span>
  )
}
