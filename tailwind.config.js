/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Sora"', '"IBM Plex Sans"', '"Noto Sans Arabic"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
