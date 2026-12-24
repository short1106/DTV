/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        grund: '#0e0b14',
        flaeche: '#1f192a',
        erhoben: '#2f2242',
        linie: '#5b4d70',
        platte: '#e9e4f2',
        text: '#f6f3fa',
        leise: '#bcb0cd',
        akzent: { DEFAULT: '#cb82ff', tief: '#3d1c61' },
        fehler: '#ff9b8a',
        warnung: '#ffd27a',
      },
      fontFamily: {
        titel: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
        marke: ['Montserrat', 'system-ui', 'sans-serif'],
        sans: ['"Figtree Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
