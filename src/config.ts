import { parseYouTubeVideoId } from './lib/youtube'

// Configuración del cliente. Vite sólo expone variables con prefijo VITE_.
// En producción, VITE_API_URL debe apuntar al backend público.
const rawApiUrl = import.meta.env.VITE_API_URL as string | undefined

/** URL base del backend sin barra final. */
export const API_URL = (rawApiUrl ?? '').replace(/\/+$/, '')

// Client ID público de Google OAuth (tipo "Aplicación web"). Es el mismo valor
// configurado en el backend como GOOGLE_CLIENT_ID. Vacío deshabilita el botón.
const rawGoogleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

/** Client ID público usado por Google Identity Services. */
export const GOOGLE_CLIENT_ID = (rawGoogleClientId ?? '').trim()

/** Clave de localStorage donde se guarda la sesión. */
export const TOKEN_STORAGE_KEY = 'hub3.tokens.v1'

// Media opcional del hero: un fragmento de YouTube (contenido de artista), un
// video propio o una imagen. Si no se configura, el hero usa la animación CSS
// de respaldo.
const rawHeroMedia = (import.meta.env.VITE_HERO_MEDIA_URL as string | undefined) ?? ''
const rawHeroType = (import.meta.env.VITE_HERO_MEDIA_TYPE as string | undefined) ?? ''
const rawHeroPoster = (import.meta.env.VITE_HERO_POSTER_URL as string | undefined) ?? ''
const rawHeroStart = (import.meta.env.VITE_HERO_VIDEO_START as string | undefined) ?? ''
const rawHeroEnd = (import.meta.env.VITE_HERO_VIDEO_END as string | undefined) ?? ''
const rawHeroAspect = (import.meta.env.VITE_HERO_VIDEO_ASPECT as string | undefined) ?? ''

export const HERO_MEDIA_URL = rawHeroMedia.trim()
export const HERO_POSTER_URL = rawHeroPoster.trim()

/** ID de YouTube ya normalizado (null si la URL no es de YouTube). */
export const HERO_YOUTUBE_VIDEO_ID = parseYouTubeVideoId(HERO_MEDIA_URL)

export type HeroMediaKind = 'youtube' | 'video' | 'image'

/**
 * Tipo de media del hero. Acepta `youtube`, `video` o `image`; si se omite se
 * detecta por la URL. Una URL de YouTube siempre se trata como `youtube`
 * aunque el .env diga `video`, porque un <video> no puede reproducirla.
 */
function detectHeroMediaKind(): HeroMediaKind {
  const declared = rawHeroType.trim().toLowerCase()
  if (declared === 'youtube') return 'youtube'
  if (declared === 'video') {
    return HERO_YOUTUBE_VIDEO_ID ? 'youtube' : 'video'
  }
  if (declared === 'image') return 'image'
  if (HERO_YOUTUBE_VIDEO_ID) return 'youtube'
  return /\.(mp4|webm|ogv|mov|m4v)(?:[?#]|$)/i.test(HERO_MEDIA_URL) ? 'video' : 'image'
}

export const HERO_MEDIA_KIND = detectHeroMediaKind()

/** Convierte segundos desde env o desde `?start=`/`?end=` de la URL. */
function heroSeconds(value: string | null | undefined): number {
  if (!value) return 0
  const parsed = Number.parseFloat(value.trim().replace(/s$/i, ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** Lee `start`/`end` de la URL de YouTube como respaldo de las variables. */
function youTubeTimeParam(key: 'start' | 'end'): number {
  try {
    const url = new URL(HERO_MEDIA_URL, 'https://www.youtube.com')
    return heroSeconds(url.searchParams.get(key))
  } catch {
    return 0
  }
}

/** Segundo donde arranca el fragmento del hero (0 = desde el inicio). */
export const HERO_VIDEO_START = heroSeconds(rawHeroStart) || youTubeTimeParam('start')

/** Segundo donde termina el fragmento (0 = reproducir completo). */
const rawHeroEndSeconds = heroSeconds(rawHeroEnd) || youTubeTimeParam('end')
export const HERO_VIDEO_END =
  rawHeroEndSeconds > HERO_VIDEO_START ? rawHeroEndSeconds : 0

/**
 * Relación de aspecto del video del hero (ancho / alto). Acepta `4/3`, `4:3`
 * o un número como `1.333`. Se usa para recortar el iframe en "cover" sin
 * dejar barras negras. Por defecto, 16/9.
 */
function heroAspect(value: string): number {
  const raw = value.trim().replace(',', '.')
  const pair = /^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/i.exec(raw)
  const ratio = pair ? Number(pair[1]) / Number(pair[2]) : Number(raw)
  return Number.isFinite(ratio) && ratio >= 0.5 && ratio <= 3 ? ratio : 16 / 9
}

export const HERO_VIDEO_ASPECT = heroAspect(rawHeroAspect)

/** Cantidad de publicaciones por página del feed. */
export const FEED_PAGE_SIZE = 10

/** Límites de media alineados con el backend. */
export const MAX_MEDIA_ITEMS = 6
export const MAX_VIDEOS = 1
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
