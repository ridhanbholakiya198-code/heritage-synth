/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Bhaktapur at dusk: warm night, kiln clay, plaster, sandstone, terracotta, marigold, sky teal
        night: { DEFAULT: '#14100D', 900: '#0E0B09', 800: '#1B1410', 700: '#251A14', 600: '#33241B' },
        kiln: '#4A3426',
        plaster: '#F0E4CE',
        sand: '#C9A27A',
        terracotta: { DEFAULT: '#C4603B', deep: '#9E4527' },
        marigold: { DEFAULT: '#F2B04C', soft: '#F7CC85' },
        dusk: { DEFAULT: '#86B5B1', deep: '#4F807D' },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        deva: ['"Tiro Devanagari Hindi"', '"Cormorant Garamond"', 'serif'],
        ui: ['"Hanken Grotesk"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
