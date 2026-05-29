/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        primary: {
          50: '#e6f7f3',
          100: '#b3e8db',
          200: '#80d9c3',
          300: '#4dcaab',
          400: '#26bf9c',
          500: '#00D4AA',
          600: '#00b892',
          700: '#009d7b',
          800: '#008264',
          900: '#00674e',
        },
        navy: {
          50: '#e8ecf1',
          100: '#c5cfdc',
          200: '#9eb2c7',
          300: '#7795b2',
          400: '#597fa2',
          500: '#3b6992',
          600: '#355f89',
          700: '#2d527d',
          800: '#264671',
          900: '#0A2540',
          950: '#071a2e',
        },
        warn: {
          400: '#ff8c5a',
          500: '#FF6B35',
          600: '#e55a24',
        },
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
