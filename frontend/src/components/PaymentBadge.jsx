const STYLES = {
  Pending: 'bg-warning/15 text-warning',
  Overdue: 'bg-danger/15 text-danger',
  Cleared: 'bg-success/15 text-success',
}

/** Shows nothing for a visit without a payment. */
export default function PaymentBadge({ status }) {
  if (!STYLES[status]) return null
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${STYLES[status]}`}
    >
      {status}
    </span>
  )
}
