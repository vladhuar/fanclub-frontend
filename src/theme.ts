import { brandName, club } from './club'

type RGB = [number, number, number]

/** Convierte #rgb o #rrggbb en sus tres canales. */
function parseHex(hex: string): RGB {
  let value = hex.trim().replace('#', '')
  if (value.length === 3) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('')
  }
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`Color hex inválido en club.ts: ${hex}`)
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

/** Devuelve el color en el formato que espera Tailwind (canales sin comas). */
function channels([red, green, blue]: RGB): string {
  return `${red} ${green} ${blue}`
}

/** Mezcla dos colores: ratio 0 devuelve `from` y ratio 1 devuelve `to`. */
function mix(from: RGB, to: RGB, ratio: number): RGB {
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
  return [
    clamp(from[0] + (to[0] - from[0]) * ratio),
    clamp(from[1] + (to[1] - from[1]) * ratio),
    clamp(from[2] + (to[2] - from[2]) * ratio),
  ]
}

/**
 * Aplica la paleta del club como variables CSS y ajusta los metadatos del
 * documento. Los componentes usan clases (`bg-brand`, `text-paper`), así que un
 * cambio acá repinta toda la aplicación sin tocar el resto del código.
 */
export function applyClubTheme(): void {
  const { theme } = club
  const ink = parseHex(theme.ink)
  const brand = parseHex(theme.brand)
  const paper = parseHex(theme.paper)

  const values: Record<string, string> = {
    '--color-ink': channels(ink),
    '--color-panel': channels(parseHex(theme.panel)),
    '--color-line': channels(parseHex(theme.line)),
    '--color-brand': channels(brand),
    '--color-paper': channels(paper),
    '--color-mute': channels(parseHex(theme.mute)),
    // Tonos derivados para los degradados del hero y las texturas.
    '--color-brand-bright': channels(mix(brand, paper, 0.22)),
    '--color-brand-deep': channels(mix(brand, ink, 0.42)),
  }

  const root = document.documentElement
  for (const [name, value] of Object.entries(values)) {
    root.style.setProperty(name, value)
  }

  document.title = `${brandName} — ${club.tagline}`
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.ink)
}
