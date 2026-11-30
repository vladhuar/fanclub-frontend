// Utilidades compartidas para la IFrame Player API de YouTube.
// Las usan el reproductor global y el fondo del hero, así la API se carga una
// sola vez aunque haya varios reproductores en la misma página.

export interface YTPlayer {
  playVideo: () => void
  pauseVideo: () => void
  stopVideo: () => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState: () => number
  loadVideoById: (options: { videoId: string }) => void
  loadPlaylist: (options: { list: string; listType?: string; index?: number }) => void
  playVideoAt: (index: number) => void
  nextVideo: () => void
  previousVideo: () => void
  getPlaylist: () => string[] | undefined
  getPlaylistIndex: () => number
  getVideoData: () => { video_id?: string; title?: string } | undefined
  destroy: () => void
}

export interface YTPlayerOptions {
  width?: string | number
  height?: string | number
  /** Video que carga el reproductor al inicializarse. */
  videoId?: string
  /** Dominio del reproductor (p. ej. `https://www.youtube-nocookie.com`). */
  host?: string
  playerVars?: Record<string, string | number>
  events?: {
    onReady?: () => void
    onStateChange?: (event: { data: number }) => void
    onError?: (event: { data: number }) => void
  }
}

export interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer
}

export type YouTubeWindow = Window & {
  YT?: YTNamespace
  onYouTubeIframeAPIReady?: () => void
}

/** Estados públicos de la IFrame Player API. */
export const YT_UNSTARTED = -1
export const YT_ENDED = 0
export const YT_PLAYING = 1
export const YT_PAUSED = 2
export const YT_BUFFERING = 3
export const YT_CUED = 5

/** Los IDs de YouTube son 11 caracteres de base64 url-safe. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

let apiPromise: Promise<void> | null = null

/** Carga la IFrame Player API una sola vez y la comparte entre montajes. */
export function loadYouTubeApi(): Promise<void> {
  const ytWindow = window as YouTubeWindow
  if (ytWindow.YT?.Player) return Promise.resolve()
  if (apiPromise) return apiPromise

  apiPromise = new Promise<void>((resolve, reject) => {
    const previous = ytWindow.onYouTubeIframeAPIReady
    ytWindow.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve()
    }

    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      // Permite reintentar en el próximo montaje si falló la red.
      apiPromise = null
      reject(new Error('No pudimos cargar el reproductor de YouTube.'))
    }
    document.head.appendChild(script)
  })

  return apiPromise
}

/** ¿El host pertenece a YouTube (incluida la variante sin cookies)? */
export function isYouTubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  return (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com')
  )
}

/**
 * Extrae el ID de un video desde cualquier formato habitual de YouTube:
 * `watch?v=`, `youtu.be/`, `embed/`, `shorts/`, `live/`, `youtube-nocookie`,
 * un ID suelto o una URL relativa del propio sitio.
 */
export function parseYouTubeVideoId(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  if (VIDEO_ID.test(value)) return value

  let url: URL
  try {
    url = new URL(value, 'https://www.youtube.com')
  } catch {
    return null
  }

  if (!isYouTubeHost(url.hostname)) return null

  if (url.hostname.toLowerCase().replace(/^www\./, '') === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id && VIDEO_ID.test(id) ? id : null
  }

  const fromQuery = url.searchParams.get('v')
  if (fromQuery && VIDEO_ID.test(fromQuery)) return fromQuery

  const segments = url.pathname.split('/').filter(Boolean)
  const marker = segments[0]
  if (marker && ['embed', 'shorts', 'live', 'v', 'e'].includes(marker)) {
    const id = segments[1]
    if (id && VIDEO_ID.test(id)) return id
  }

  return null
}

export type YouTubeThumbnailQuality = 'maxresdefault' | 'sddefault' | 'hqdefault' | 'mqdefault'

/** URL de la miniatura oficial de un video; sirve como poster de respaldo. */
export function youtubeThumbnail(
  videoId: string,
  quality: YouTubeThumbnailQuality = 'maxresdefault',
): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/${quality}.jpg`
}
