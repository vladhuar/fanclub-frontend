import { youtubeThumbnail } from './youtube'

/** Tema tal como se escribe en el JSON. */
export interface Track {
  title: string
  duration?: string
  featured?: boolean
  /** URL completa de YouTube. También se acepta un ID suelto en `youtubeVideoId`. */
  youtubeUrl?: string
  /** ID de video de YouTube (11 caracteres). Es lo que permite reproducir canción por canción. */
  youtubeVideoId?: string
}

/** Secciones visibles de la página. */
export type SectionId = 'discografia' | 'singles' | 'otros'

export interface Section {
  id: SectionId
  label: string
}

/** Entrada tal como se escribe en el JSON: solo `youtubePlaylistUrl` es necesario. */
export interface ReleaseInput {
  id?: string
  title?: string
  year?: number
  type?: string
  /** Fuerza la sección; si se omite se deduce del `type`. */
  section?: string
  accent?: string
  /** Portada propia para la pestaña. Si falta se usa la miniatura de YouTube. */
  cover?: string
  description?: string
  /** Texto propio de la ficha: párrafo visible en la página del álbum. */
  summary?: string
  youtubePlaylistUrl?: string
  /** Compatibilidad con el campo antiguo; se acepta igual que la URL. */
  youtubePlaylistId?: string
  tracks?: Track[]
}

/** Entrada ya normalizada: lo que consume el render. */
export interface Release {
  id: string
  title: string
  year?: number
  type: string
  section: SectionId
  accent: string
  cover?: string
  description?: string
  summary?: string
  playlistId?: string
  tracks: Track[]
}

export interface ReleaseGroup extends Section {
  releases: Release[]
}

export interface DiscographyFile {
  title: string
  intro: string
  updated_at?: string
  releases: ReleaseInput[]
}

export interface Discography {
  title: string
  intro: string
  updated_at?: string
  releases: Release[]
}

/** Orden de las pestañas de sección. */
export const SECTIONS: ReadonlyArray<Section> = [
  { id: 'discografia', label: 'Discografía' },
  { id: 'singles', label: 'Singles' },
  { id: 'otros', label: 'Otros' },
]

/** Paleta rotativa para lanzamientos sin `accent` propio. */
const ACCENTS = ['#2f9e62', '#1f7a4d', '#3ac279', '#12643a', '#5bb181', '#215f40']

const FALLBACK_ACCENT = '#2f9e62'
const INK = '#0e0e12'
const PANEL = '#17171d'
const PAPER = '#f5f3ee'

const YOUTUBE_HOSTS = /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,}$/
const VIDEO_ID = /^[A-Za-z0-9_-]{6,}$/

/** Acepta un ID suelto o una URL de YouTube con `?list=` y devuelve solo el ID. */
function getPlaylistId(input: ReleaseInput): string | null {
  const raw = (input.youtubePlaylistUrl ?? input.youtubePlaylistId ?? '').trim()
  if (!raw) return null
  if (PLAYLIST_ID.test(raw)) return raw

  try {
    const url = new URL(raw)
    if (!YOUTUBE_HOSTS.test(url.hostname)) return null
    const list = url.searchParams.get('list')?.trim()
    return list && PLAYLIST_ID.test(list) ? list : null
  } catch {
    return null
  }
}

/** Extrae el ID de video desde `youtubeUrl`/`youtubeVideoId`. */
export function parseVideoId(track: Track): string | undefined {
  const raw = track.youtubeUrl?.trim()
  if (raw) {
    try {
      const url = new URL(raw)
      const host = url.hostname.replace(/^www\./, '')
      if (host === 'youtu.be') {
        const id = url.pathname.split('/').filter(Boolean)[0]
        if (id) return id
      }
      if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
        const fromQuery = url.searchParams.get('v')
        if (fromQuery) return fromQuery
        const parts = url.pathname.split('/').filter(Boolean)
        if (['embed', 'shorts', 'live'].includes(parts[0] ?? '') && parts[1]) return parts[1]
      }
    } catch {
      // Puede ser un ID suelto.
    }
    if (VIDEO_ID.test(raw)) return raw
  }

  return track.youtubeVideoId?.trim() || undefined
}

/** URL para abrir el tema en YouTube. Sin ID no se muestra enlace. */
export function trackLink(track: Track, playlistId?: string): string | null {
  const explicit = track.youtubeUrl?.trim()
  if (explicit) return explicit

  const videoId = parseVideoId(track)
  if (!videoId) return null

  const url = new URL('https://www.youtube.com/watch')
  url.searchParams.set('v', videoId)
  if (playlistId) url.searchParams.set('list', playlistId)
  return url.toString()
}

/**
 * Cola interna del reproductor: mantiene el orden y los IDs del JSON.
 * `index` es 0-based porque así lo espera la API de YouTube en `loadPlaylist`
 * y `playVideoAt`.
 */
export function buildQueue(release: Release) {
  return release.tracks.map((track, index) => ({
    title: track.title,
    videoId: parseVideoId(track),
    index,
  }))
}

/** Ruta pública del detalle de un lanzamiento (`/discografia/carmesi`). */
export function releasePath(id: string): string {
  return `/discografia/${encodeURIComponent(id)}`
}

/** Título visible de la ficha: "Carmesí de José Madero". */
export function releaseHeading(release: Release): string {
  return `${release.title} de José Madero`
}

/** Normaliza texto para comparar secciones y tipos sin acentos ni mayúsculas. */
function normalizeText(value?: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Sección del lanzamiento. Si el JSON trae `section` se respeta; si no, un
 * `type` que contenga "single" va a Singles y el resto a Discografía.
 */
export function sectionFor(section: string | undefined, type: string | undefined): SectionId {
  const declared = normalizeText(section)
  if (
    declared === 'otro' ||
    declared === 'otros' ||
    declared === 'otras' ||
    declared === 'other' ||
    declared === 'others'
  ) {
    return 'otros'
  }
  if (declared === 'single' || declared === 'singles') return 'singles'
  if (
    declared === 'discografia' ||
    declared === 'discography' ||
    declared === 'album' ||
    declared === 'albumes'
  ) {
    return 'discografia'
  }

  return normalizeText(type).includes('single') ? 'singles' : 'discografia'
}

/** Rellena los campos que el JSON puede omitir. */
export function normalizeRelease(input: ReleaseInput, index: number): Release {
  const playlistId = getPlaylistId(input)

  return {
    id: input.id?.trim() || playlistId || `release-${index + 1}`,
    title: input.title?.trim() || `Playlist ${index + 1}`,
    year:
      typeof input.year === 'number' && Number.isFinite(input.year) ? input.year : undefined,
    type: input.type?.trim() || 'Playlist',
    section: sectionFor(input.section, input.type),
    accent: safeAccent(input.accent?.trim() || ACCENTS[index % ACCENTS.length]),
    cover: input.cover?.trim() || undefined,
    description: input.description?.trim() || undefined,
    summary: input.summary?.trim() || undefined,
    playlistId: playlistId ?? undefined,
    tracks: Array.isArray(input.tracks)
      ? input.tracks
          .filter((track) => Boolean(track?.title?.trim()))
          .map((track) => ({ ...track, title: track.title.trim() }))
      : [],
  }
}

/** Iniciales para la portada generada de cada lanzamiento. */
export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * Portada de la pestaña: `cover` del JSON, miniatura del primer tema con video
 * ID, o `null` para que el componente dibuje el degradado con iniciales.
 */
export function releaseCover(release: Release): string | null {
  const custom = release.cover?.trim()
  if (custom) return custom

  for (const track of release.tracks) {
    const videoId = parseVideoId(track)
    if (videoId) return youtubeThumbnail(videoId, 'mqdefault')
  }

  return null
}

/* ------------------------------------------------------------------ color */

function parseHex(hex: string): [number, number, number] | null {
  let value = hex.trim().replace(/^#/, '')
  if (value.length === 3) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('')
  }
  if (!/^[0-9a-f]{6}$/i.test(value)) return null
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

function safeAccent(accent?: string): string {
  const value = accent?.trim()
  return value && parseHex(value) ? value : FALLBACK_ACCENT
}

/** Color del acento con transparencia, para bordes y brillos suaves. */
export function accentAlpha(accent: string | undefined, alpha: number): string {
  const [red, green, blue] = parseHex(safeAccent(accent)) ?? parseHex(FALLBACK_ACCENT)!
  const opacity = Math.max(0, Math.min(1, alpha))
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`
}

function channelLuminance(channel: number): number {
  const value = channel / 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const [red, green, blue] = parseHex(hex) ?? parseHex(FALLBACK_ACCENT)!
  return (
    0.2126 * channelLuminance(red) +
    0.7152 * channelLuminance(green) +
    0.0722 * channelLuminance(blue)
  )
}

function contrast(first: string, second: string): number {
  const firstLuminance = luminance(first)
  const secondLuminance = luminance(second)
  const lighter = Math.max(firstLuminance, secondLuminance)
  const darker = Math.min(firstLuminance, secondLuminance)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Texto legible sobre un fondo pintado con el acento. */
export function readableText(accent: string | undefined): string {
  const safe = safeAccent(accent)
  return contrast(safe, INK) >= contrast(safe, PAPER) ? INK : PAPER
}

/**
 * Acento para texto sobre el panel oscuro. Si el color es demasiado oscuro se
 * usa el color de texto principal, así el badge sigue siendo legible.
 */
export function accentForeground(accent: string | undefined): string {
  const safe = safeAccent(accent)
  return contrast(safe, PANEL) >= 4.5 ? safe : PAPER
}
