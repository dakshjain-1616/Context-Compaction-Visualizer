/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        retained: '#22c55e',
        summarized: '#eab308',
        dropped: '#ef4444',
      },
    },
  },
  plugins: [],
};