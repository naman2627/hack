/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // The theme. Change these seven shades to recolour the app.
        brand: {
          900: '#0C202C',
          800: '#1C3D54',
          700: '#2A5D82',
          500: '#3F84B3',
          300: '#69AED6',
          200: '#A5D2EA',
          50: '#E3F1F9',
        },
        paper: '#FBFDFF',
        canvas: '#EEF6FB',
        ink: '#0C202C',
        muted: '#4C6373',
        line: '#CDE1EE',
        accent: { DEFAULT: '#2A5D82', dark: '#1C3D54' },
        // Meaning, not theme: green for WhatsApp and positive, warm for warnings.
        success: { DEFAULT: '#1F7A5A', dark: '#185F46' },
        warning: '#A8681C',
        danger: '#BF3F38',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Montserrat Variable"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        arrive: {
          '0%, 40%': { backgroundColor: 'rgb(165 210 234 / 0.7)' },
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
