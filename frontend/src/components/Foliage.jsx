import { useId } from 'react'

const TONES = {
  fresh: ['#8CC766', '#3B7A35', '#CDE8B4'],
  sage: ['#8DB297', '#466F59', '#D3E4D5'],
  deep: ['#4F8A6E', '#1F4A3B', '#9CC4AE'],
  gold: ['#F0D19B', '#B98748', '#8F6431'],
  bark: ['#A98A6C', '#5E4534', '#D9C0A2'],
}

// Back to front. Every leaf grows from (x, y) and points along its rotation.
const LEAVES = [
  { x: 640, y: 440, turn: 14, size: 1.5, tone: 'deep' },
  { x: 560, y: 330, turn: 48, size: 1.35, tone: 'deep' },
  { x: 700, y: 230, turn: -16, size: 1.35, tone: 'sage' },
  { x: 430, y: 150, turn: -72, size: 1, tone: 'fresh' },
  { x: 520, y: 170, turn: -32, size: 1.05, tone: 'fresh' },
  { x: 590, y: 190, turn: 8, size: 1.1, tone: 'sage' },
  { x: 500, y: 350, turn: -30, size: 1.15, tone: 'sage' },
  { x: 540, y: 330, turn: 10, size: 1.3, tone: 'deep' },
  { x: 390, y: 440, turn: 56, size: 1.75, tone: 'bark' },
  { x: 372, y: 440, turn: -10, size: 1.15, tone: 'gold' },
]

const BLADE = 'M0 0C62 -36 74 -126 0 -200C-74 -126 -62 -36 0 0Z'
const SHADED_HALF = 'M0 0C-62 -36 -74 -126 0 -200Z'
const VEINS = [26, 50, 74, 98, 122, 146].map((y) => {
  const reach = 50 * Math.sin((Math.PI * (y + 18)) / 200)
  return `M0 ${-y}Q${reach * 0.5} ${-y - 8} ${reach} ${-y - 28}M0 ${-y}Q${-reach * 0.5} ${-y - 8} ${-reach} ${-y - 28}`
}).join('')

/** The leaf arrangement behind the recorder. Purely decorative. */
export default function Foliage({ className = '' }) {
  const id = useId()

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 700 420"
      preserveAspectRatio="xMaxYMid slice"
      className={className}
    >
      <defs>
        <linearGradient id={`${id}soil`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#85594A" />
          <stop offset="1" stopColor="#4E3128" />
        </linearGradient>
        {Object.entries(TONES).map(([tone, [light, dark]]) => (
          <linearGradient key={tone} id={`${id}${tone}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={light} />
            <stop offset="1" stopColor={dark} />
          </linearGradient>
        ))}
      </defs>

      <path d="M500 0C440 130 470 270 360 420H712V0Z" fill="#12332B" opacity="0.3" />
      <path d="M512 0C452 130 482 270 372 420H700V0Z" fill={`url(#${id}soil)`} />

      {LEAVES.map(({ x, y, turn, size, tone }, i) => (
        <g key={i}>
          <path
            d={BLADE}
            transform={`translate(${x + 9} ${y + 13}) rotate(${turn}) scale(${size})`}
            fill="#0E241E"
            opacity="0.28"
          />
          <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
            <g className="sway" style={{ animationDelay: `${i * -0.9}s` }}>
              <path d={BLADE} fill={`url(#${id}${tone})`} />
              <path d={SHADED_HALF} fill="#0E241E" opacity="0.14" />
              <path d={VEINS} fill="none" stroke={TONES[tone][2]} strokeWidth="1" opacity="0.5" />
              <path d="M0 34V-194" stroke={TONES[tone][2]} strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  )
}
