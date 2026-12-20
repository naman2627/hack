/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Black theme. Filled accent surfaces carry canvas-coloured text.
        canvas: '#0A0A0A',
        paper: '#151515',
        ink: '#F4F4F4',
        muted: '#A3A3A3',
        line: '#2C2C2C',
        accent: { DEFAULT: '#F4F4F4', dark: '#D0D0D0' },
        success: '#4CC38A',
        warning: '#E3A84B',
        danger: '#F2736B',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Montserrat Variable"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        arrive: {
          '0%, 40%': { backgroundColor: 'rgb(255 255 255 / 0.16)' },
          '100%': { backgroundColor: 'transparent' },
        },
        rise: { from: { opacity: 0, transform: 'translateY(14px)' } },
        drop: { from: { opacity: 0, transform: 'translateY(-18px)' } },
        pop: {
          '0%': { opacity: 0, transform: 'scale(0.6)' },
          '65%': { opacity: 1, transform: 'scale(1.08)' },
        },
        ripple: {
          from: { opacity: 0.35, transform: 'scale(1)' },
          '80%, 100%': { opacity: 0, transform: 'scale(var(--ripple, 1.6))' },
        },
        shake: {
          '0%, 100%': { transform: 'rotate(0)' },
          '20%, 60%': { transform: 'rotate(-14deg)' },
          '40%, 80%': { transform: 'rotate(14deg)' },
        },
        blink: { '50%': { opacity: 0.2 } },
        bounceBar: {
          '0%, 100%': { transform: 'scaleY(0.3)' },
          '50%': { transform: 'scaleY(1)' },
        },
        'toast-in': { from: { opacity: 0, transform: 'translateY(24px) scale(0.96)' } },
        'toast-out': { to: { opacity: 0, transform: 'translateY(12px)' } },
      },
      animation: {
        arrive: 'drop 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) backwards, arrive 2.4s ease-out',
        rise: 'rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) backwards',
        pop: 'pop 0.4s ease-out backwards',
        ripple: 'ripple 2.6s ease-out infinite',
        shake: 'shake 0.6s ease-in-out 0.45s',
        blink: 'blink 1.2s ease-in-out infinite',
        bar: 'bounceBar 1.4s ease-in-out infinite',
        'toast-in': 'toast-in 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) backwards',
        'toast-out': 'toast-out 0.25s ease-in forwards',
      },
    },
  },
  plugins: [],
}
