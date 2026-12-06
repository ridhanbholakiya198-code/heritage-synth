/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ebony: {
          DEFAULT: '#12100E',
          900: '#0D0B0A',
          800: '#1A1714',
          700: '#241F1A',
          600: '#2F2922',
        },
        gold: {
          DEFAULT: '#D4AF37',
          soft: '#E8CF7A',
          dim: '#8A7424',
        },
        ivory: '#F3EAD7',
        brass: '#B08D57',
      },
      fontFamily: {
        display: ['"Palatino Linotype"', '"Book Antiqua"', 'Palatino', 'Georgia', 'serif'],
        ui: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
