/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        grund: '#1a1f24',
        flaeche: '#232a31',
        erhoben: '#2f3942',
        linie: '#46535f',
        platte: '#c9d3da',
        text: '#eef4f7',
        leise: '#a5b5c0',
        cyan: { DEFAULT: '#22d3ee', tief: '#0b3f4a' },
        fehler: '#ff9b8a',
        warnung: '#ffd27a',
      },
      fontFamily: { sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [],
};
