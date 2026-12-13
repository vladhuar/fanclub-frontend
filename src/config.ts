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

// Media opcional del hero: una imagen o un video propio. Por defecto usa
// /portada.png y conserva la animación de la aurora encima. Sin media, el hero
// queda solo con la animación CSS. YouTube ya no se usa como fondo: para
// cumplir sus políticas el reproductor tendría que quedar visible con sus
// controles, sin póster ni overlays encima.
const HERO_DEFAULT_IMAGE = '/portada.png'
const rawHeroMedia = (import.meta.env.VITE_HERO_MEDIA_URL as string | undefined) ?? ''
const rawHeroType = (import.meta.env.VITE_HERO_MEDIA_TYPE as string | undefined) ?? ''
const rawHeroPoster = (import.meta.env.VITE_HERO_POSTER_URL as string | undefined) ?? ''
const rawHeroStart = (import.meta.env.VITE_HERO_VIDEO_START as string | undefined) ?? ''
const rawHeroEnd = (import.meta.env.VITE_HERO_VIDEO_END as string | undefined) ?? ''

const trimmedHeroMedia = rawHeroMedia.trim()
/** Una URL de YouTube se ignora: el hero cae en la imagen por defecto. */
const heroMediaIsYouTube = Boolean(parseYouTubeVideoId(trimmedHeroMedia))

export const HERO_MEDIA_URL =
  trimmedHeroMedia && !heroMediaIsYouTube ? trimmedHeroMedia : HERO_DEFAULT_IMAGE
export const HERO_POSTER_URL = rawHeroPoster.trim()

export type HeroMediaKind = 'video' | 'image'

/**
 * Tipo de media del hero. Si se omite, se detecta por la URL. Cualquier
 * configuración de YouTube (`youtube` o una URL de YouTube) se trata como
 * imagen para no volver a introducir un fondo no conforme.
 */
function detectHeroMediaKind(): HeroMediaKind {
  const declared = rawHeroType.trim().toLowerCase()
  if (declared === 'video' && trimmedHeroMedia && !heroMediaIsYouTube) return 'video'
  if (declared === 'image' || declared === 'youtube' || heroMediaIsYouTube) return 'image'
  return /\.(mp4|webm|ogv|mov|m4v)(?:[?#]|$)/i.test(HERO_MEDIA_URL) ? 'video' : 'image'
}

export const HERO_MEDIA_KIND = detectHeroMediaKind()

/** Convierte segundos desde env. */
function heroSeconds(value: string | null | undefined): number {
  if (!value) return 0
  const parsed = Number.parseFloat(value.trim().replace(/s$/i, ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** Segundo donde arranca el fragmento del hero (0 = desde el inicio). */
export const HERO_VIDEO_START = heroSeconds(rawHeroStart)

/** Segundo donde termina el fragmento (0 = reproducir completo). */
const rawHeroEndSeconds = heroSeconds(rawHeroEnd)
export const HERO_VIDEO_END =
  rawHeroEndSeconds > HERO_VIDEO_START ? rawHeroEndSeconds : 0

/** Cantidad de publicaciones por página del feed. */
export const FEED_PAGE_SIZE = 10

/** Límites de media alineados con el backend. */
export const MAX_MEDIA_ITEMS = 6
export const MAX_VIDEOS = 1
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
