const PERIOD = 600

const LINES = [
  { height: 62, phase: 0, color: '#A5D2EA', width: 2.5, opacity: 0.95, seconds: 9 },
  { height: 48, phase: 1.3, color: '#69AED6', width: 2, opacity: 0.8, seconds: 13 },
  { height: 74, phase: 2.4, color: '#3F84B3', width: 2, opacity: 0.75, seconds: 11 },
  { height: 36, phase: 3.6, color: '#A5D2EA', width: 1.5, opacity: 0.45, seconds: 7 },
  { height: 84, phase: 4.7, color: '#2A5D82', width: 2, opacity: 0.8, seconds: 16 },
]

/** One extra period is drawn, so sliding by exactly one period loops unseen. */
function linePath({ height, phase }) {
  let path = ''
  for (let x = 0; x <= PERIOD * 3; x += 12) {
    const turn = (x / PERIOD) * Math.PI * 2
    const y = 100 + height * Math.sin(turn + phase) * (0.65 + 0.35 * Math.cos(turn * 2 + phase))
    path += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`
  }
  return path
}

const PATHS = LINES.map(linePath)

/** Flowing voice lines behind the microphone. Purely decorative. */
export default function Waves({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 200"
      preserveAspectRatio="none"
      className={`waves ${className}`}
    >
      {LINES.map(({ color, width, opacity, seconds }, i) => (
        <path
          key={i}
          d={PATHS[i]}
          fill="none"
          stroke={color}
          strokeWidth={width}
          opacity={opacity}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          style={{ animationDuration: `${seconds}s` }}
        />
      ))}
    </svg>
  )
}
