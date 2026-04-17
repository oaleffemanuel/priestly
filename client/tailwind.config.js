/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#fdf8f0',
          100: '#faecd8',
          200: '#f4d5a8',
          300: '#edb870',
          400: '#e69a3e',
          500: '#c97d1e',
          600: '#a66318',
          700: '#834b14',
          800: '#6b3a14',
          900: '#5a3015',
        },
        warm: {
          50: '#faf7f4',
          100: '#f3ede6',
          200: '#e8ddd0',
          300: '#d4c3ab',
          400: '#bfa68a',
          500: '#a88b6e',
          600: '#957560',
          700: '#7d6050',
          800: '#675045',
          900: '#56433b',
        },
        accent: {
          DEFAULT: '#7b5e3d',
          light: '#a68359',
          dark: '#5a4028',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'system-ui', 'sans-serif'],
        serif: ['Merriweather', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
