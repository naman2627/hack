/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F1E7D3',
        paper: '#FCF7EC',
        ink: '#1C2F29',
        muted: '#5F6A5A',
        line: '#E4D8C0',
        cream: '#F9EBD0',
        sand: { DEFAULT: '#EBC18F', dark: '#DFAE74' },
        pine: { DEFAULT: '#1D4740', light: '#2F6B5C' },
        moss: { DEFAULT: '#436B38', light: '#5A8649' },
        soil: { DEFAULT: '#54362B', light: '#77503F' },
        clay: { DEFAULT: '#7D5733', light: '#946B43' },
        accent: { DEFAULT: '#2F6B57', dark: '#235244' },
        success: { DEFAULT: '#2E7D4F', dark: '#23633E' },
        warning: '#A8681C',
        danger: '#B5442F',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Montserrat Variable"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        arrive: {
          '0%, 40%': { backgroundColor: 'rgb(235 193 143 / 0.6)' },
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
