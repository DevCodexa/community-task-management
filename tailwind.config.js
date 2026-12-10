/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        coal: {
          900: 'rgb(var(--theme-coal-900) / <alpha-value>)',
          800: 'rgb(var(--theme-coal-800) / <alpha-value>)',
          700: 'rgb(var(--theme-coal-700) / <alpha-value>)',
          600: 'rgb(var(--theme-coal-600) / <alpha-value>)',
        },
        silver: {
          100: 'rgb(var(--theme-text-primary) / <alpha-value>)',
          200: 'rgb(var(--theme-text-primary) / <alpha-value>)',
          300: 'rgb(var(--theme-text-secondary) / <alpha-value>)',
          400: 'rgb(var(--theme-text-secondary) / <alpha-value>)',
          500: 'rgb(var(--theme-text-muted) / <alpha-value>)',
          600: 'rgb(var(--theme-text-muted) / <alpha-value>)',
          700: 'rgb(var(--theme-text-muted) / <alpha-value>)',
        },
        ice: {
          400: '#74c0fc',
          500: '#74c0fc',
          600: '#4dabf7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'glow-ice': '0 0 20px rgba(116, 192, 252, 0.15)',
      },
    },
  },
  plugins: [],
}

