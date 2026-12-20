/** A shop's initials, e.g. "Sharma Kirana Store" -> SK. */
export default function Avatar({ name, className = '' }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 select-none items-center justify-center rounded-full bg-accent/15 font-display font-bold text-accent ${className}`}
    >
      {initials}
    </span>
  )
}
