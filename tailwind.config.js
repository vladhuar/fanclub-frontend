/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Anton', 'Impact', 'sans-serif'],
        body: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      // Los colores se leen de variables CSS que `applyClubTheme` escribe al
      // arrancar con la paleta de `src/club.ts`. Se usan canales RGB para que
      // sigan funcionando los modificadores de opacidad (`bg-ink/90`).
      colors: {
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        panel: 'rgb(var(--color-panel) / <alpha-value>)',
        line: 'rgb(var(--color-line) / <alpha-value>)',
        brand: 'rgb(var(--color-brand) / <alpha-value>)',
        paper: 'rgb(var(--color-paper) / <alpha-value>)',
        mute: 'rgb(var(--color-mute) / <alpha-value>)',
      },
    },
  },
  plugins: [],
}
