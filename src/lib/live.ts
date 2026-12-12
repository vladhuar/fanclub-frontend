import { parseYouTubeVideoId } from './youtube'

/** Configuración tal como se escribe en `public/data/live.json`. */
export interface LiveFile {
  enabled?: boolean
  /** URL del directo de YouTube (watch, youtu.be, live, embed o ID suelto). */
  videoUrl?: string
  title?: string
  description?: string
  /** `false` oculta el chat y deja solo el reproductor. */
  chat?: boolean
  /** Texto libre para mostrar junto al badge (por ejemplo, el horario). */
  schedule?: string
  offlineMessage?: string
  updated_at?: string
}

/** Configuración ya normalizada que consume la página. */
export interface LiveConfig {
  enabled: boolean
  title: string
  description: string
  chat: boolean
  schedule?: string
  offlineMessage: string
  updatedAt?: string
  /** ID del directo, o `null` si falta la URL o no es válida. */
  videoId: string | null
  /** URL original, para los enlaces de respaldo. */
  videoUrl: string
}

const DEFAULT_TITLE = 'Estación del club'
const DEFAULT_DESCRIPTION = 'Transmisión en directo con su chat en vivo.'
const DEFAULT_OFFLINE = 'La estación no está disponible en este momento.'

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

/** Rellena los campos opcionales y extrae el ID del video. */
export function normalizeLive(file: LiveFile | null | undefined): LiveConfig {
  const videoUrl = typeof file?.videoUrl === 'string' ? file.videoUrl.trim() : ''

  return {
    enabled: file?.enabled !== false,
    title: text(file?.title, DEFAULT_TITLE),
    description: text(file?.description, DEFAULT_DESCRIPTION),
    chat: file?.chat !== false,
    schedule: text(file?.schedule, '') || undefined,
    offlineMessage: text(file?.offlineMessage, DEFAULT_OFFLINE),
    updatedAt: text(file?.updated_at, '') || undefined,
    videoId: videoUrl ? parseYouTubeVideoId(videoUrl) : null,
    videoUrl,
  }
}

/** Carga y normaliza `public/data/live.json`. La usan la página y el chat global. */
export async function fetchLive(): Promise<LiveConfig> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/live.json`, {
    cache: 'no-cache',
  })
  if (!response.ok) {
    throw new Error(`No pudimos cargar la sección en vivo (${response.status}).`)
  }
  const file = (await response.json()) as LiveFile
  return normalizeLive(file)
}

/** Página pública del directo, con su chat incluido. */
export function liveWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`
}

/** Traduce los códigos de error de la IFrame Player API del directo. */
export function livePlayerErrorMessage(code: number): string {
  if (code === 101 || code === 150) {
    return 'La transmisión no permite reproducirse fuera de YouTube.'
  }
  if (code === 100) return 'No encontramos la transmisión configurada.'
  if (code === 2) return 'La URL del directo no es válida.'
  if (code === 5) return 'Este navegador no puede reproducir la transmisión.'
  return 'No pudimos reproducir la transmisión.'
}

/**
 * Chat incrustable del directo. `embed_domain` debe coincidir con el host que
 * contiene el iframe; se calcula en runtime para que funcione en localhost y en
 * producción sin configuración extra.
 */
export function liveChatUrl(videoId: string, hostname: string): string {
  const params = new URLSearchParams({ v: videoId, dark_theme: '1' })
  if (hostname) params.set('embed_domain', hostname)
  return `https://www.youtube.com/live_chat?${params.toString()}`
}
