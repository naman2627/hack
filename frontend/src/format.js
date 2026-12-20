const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export const formatINR = (amount) => inr.format(amount)

/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date). */
export function toDateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** "2026-12-25" -> "Fri, 25 Dec". Anything else is returned untouched. */
export function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  if (!match) return value ?? ''
  if (value === toDateKey()) return 'Today'
  return new Date(+match[1], +match[2] - 1, +match[3]).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/** "10:15 AM" for a visit made today, "Sat, 19 Dec, 10:15 AM" for an older one. */
export const visitTime = ({ date, timestamp }) =>
  date && date !== toDateKey() ? `${formatDate(date)}, ${timestamp}` : timestamp

/** Clock time `minutesAgo` minutes before now, e.g. "10:15 AM". */
export const clockTime = (minutesAgo = 0) =>
  new Date(Date.now() - minutesAgo * 60000).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })

export function formatTimer(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0')
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}
