import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useFloatingCardHeight, useFloatingLayout } from '../lib/floatingLayout'
import { blurPlayer, focusPlayer, useFocusedPlayer } from '../lib/mediaFocus'
import { loadYouTubeApi, type YTPlayer, type YouTubeWindow } from '../lib/youtube'

export interface PlaybackTrack {
  title: string
  /** ID de YouTube. Si falta, se usa `index` dentro de la playlist. */
  videoId?: string
  /** Posición 0-based en la playlist, para el fallback sin `videoId`. */
  index: number
}

export interface PlaybackRequest {
  sourceId: string
  /** Playlist de contexto; opcional si los temas traen su propio `videoId`. */
  playlistId?: string
  /** Título del lanzamiento; se usa como contexto y respaldo. */
  title: string
  /** Color del lanzamiento, para la portada cuando no hay miniatura. */
  accent?: string
  tracks: PlaybackTrack[]
  startIndex?: number
}

export interface PlaybackInfo {
  sourceId: string
  playlistId?: string
  /** Título del tema en curso. */
  title: string
  /** Título del lanzamiento o playlist que lo contiene. */
  releaseTitle: string
  accent?: string
  /** ID del video que está sonando; se conoce al arrancar la reproducción. */
  videoId?: string
  cursor: number
  total: number
}

export type PlayerMode = 'hidden' | 'docked' | 'mini'

interface PlayerContextValue {
  current: PlaybackInfo | null
  isPlaying: boolean
  mode: PlayerMode
  error: string | null
  canNext: boolean
  canPrevious: boolean
  play: (request: PlaybackRequest) => void
  toggle: () => void
  pause: () => void
  /** Detiene la música y cierra la card flotante. */
  stop: () => void
  next: () => void
  previous: () => void
  registerSlot: (sourceId: string, element: HTMLDivElement | null) => void
  /**
   * Avisa cuando la música empieza a sonar. Lo usa el directo para pausarse y
   * evitar que dos audios suenen a la vez.
   */
  subscribePlay: (listener: () => void) => () => void
}

const PLAYING = 1
const PAUSED = 2

const HIDDEN_STYLE: CSSProperties = {
  position: 'fixed',
  top: '-10000px',
  left: '-10000px',
  width: 320,
  height: 180,
  opacity: 0,
  pointerEvents: 'none',
  zIndex: -1,
}

/** Card flotante abajo a la derecha, fuera de /discografia. */
const MINI_STYLE: CSSProperties = {
  position: 'fixed',
  right: '0.75rem',
  bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
  // 24rem (igual que el chat): el video queda en 216 px y YouTube mantiene sus
  // controles normales, no la barra compacta que aparece al ras de 200.
  // `100%` en un elemento fijo descuenta la barra de scroll (a diferencia de 100vw).
  width: 'min(24rem, calc(100% - 1.5rem))',
  zIndex: 60,
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

/**
 * Un solo reproductor para toda la app. El iframe vive en un portal sobre
 * `document.body`, así que no se desmonta al cambiar de ruta. En /discografia
 * se "acopla" sobre el hueco de la tarjeta activa; fuera de ahí se vuelve una
 * card flotante con el video visible y sus controles nativos.
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const [current, setCurrent] = useState<PlaybackInfo | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [mode, setMode] = useState<PlayerMode>('hidden')
  const [error, setError] = useState<string | null>(null)
  const [slotVersion, setSlotVersion] = useState(0)
  const [shellStyle, setShellStyle] = useState<CSSProperties>(HIDDEN_STYLE)

  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const readyRef = useRef(false)
  const pendingRef = useRef<number | null>(null)
  const queueRef = useRef<{
    sourceId: string
    playlistId?: string
    tracks: PlaybackTrack[]
  } | null>(null)
  const cursorRef = useRef(0)
  /** Cómo se cargó la pista actual: video suelto o playlist completa. */
  const modeRef = useRef<'video' | 'playlist'>('video')
  /** Playlist ya cargada, para usar `playVideoAt` en vez de recargarla. */
  const loadedPlaylistRef = useRef<string | null>(null)
  const slotsRef = useRef(new Map<string, HTMLDivElement>())
  const playListenersRef = useRef(new Set<() => void>())
  const currentRef = useRef<PlaybackInfo | null>(null)
  const locationRef = useRef(location)
  const endedRef = useRef<() => void>(() => {})

  currentRef.current = current
  locationRef.current = location

  /** Carga la pista `cursor` de la cola actual. */
  const apply = useCallback((cursor: number) => {
    const player = playerRef.current
    const queue = queueRef.current
    if (!player || !readyRef.current || !queue) {
      pendingRef.current = cursor
      return
    }

    const track = queue.tracks[cursor]
    cursorRef.current = cursor
    setCurrent((prev) =>
      prev
        ? {
            ...prev,
            cursor,
            total: queue.tracks.length,
            title: track?.title ?? prev.title,
            videoId: track?.videoId,
          }
        : prev,
    )

    // Canción concreta: `loadVideoById` es determinista y no depende del estado
    // de la playlist, así que cambiar de álbum nunca arrastra la anterior.
    if (track?.videoId) {
      modeRef.current = 'video'
      loadedPlaylistRef.current = null
      player.loadVideoById({ videoId: track.videoId })
      return
    }

    if (!queue.playlistId) return

    // Respaldo para temas sin ID. La API usa índices 0-based y conviene pasar
    // `listType` explícito para que el cambio de lista sea fiable.
    if (modeRef.current === 'playlist' && loadedPlaylistRef.current === queue.playlistId) {
      player.playVideoAt(track ? track.index : 0)
      return
    }

    modeRef.current = 'playlist'
    loadedPlaylistRef.current = queue.playlistId
    player.loadPlaylist({
      list: queue.playlistId,
      listType: 'playlist',
      index: track ? track.index : 0,
    })
  }, [])

  const play = useCallback(
    (request: PlaybackRequest) => {
      // Al arrancar la música, su card reemplaza a la del directo.
      focusPlayer('music')
      const maxIndex = Math.max(0, request.tracks.length - 1)
      const startIndex = Math.min(Math.max(request.startIndex ?? 0, 0), maxIndex)
      queueRef.current = {
        sourceId: request.sourceId,
        playlistId: request.playlistId,
        tracks: request.tracks,
      }
      cursorRef.current = startIndex
      setError(null)
      setCurrent({
        sourceId: request.sourceId,
        playlistId: request.playlistId,
        title: request.tracks[startIndex]?.title ?? request.title,
        releaseTitle: request.title,
        accent: request.accent,
        videoId: request.tracks[startIndex]?.videoId,
        cursor: startIndex,
        total: request.tracks.length,
      })
      apply(startIndex)
    },
    [apply],
  )

  const next = useCallback(() => {
    const queue = queueRef.current
    if (!queue) return
    const target = cursorRef.current + 1
    if (target >= queue.tracks.length) return
    apply(target)
  }, [apply])

  const previous = useCallback(() => {
    const target = cursorRef.current - 1
    if (target < 0) return
    apply(target)
  }, [apply])

  const toggle = useCallback(() => {
    const player = playerRef.current
    if (!player || !currentRef.current) return
    if (player.getPlayerState() === PLAYING) player.pauseVideo()
    else player.playVideo()
  }, [])

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo()
  }, [])

  /** Cierra la card: detiene el video y suelta el foco flotante. */
  const stop = useCallback(() => {
    try {
      playerRef.current?.stopVideo()
    } catch {
      // El player puede no estar listo todavía.
    }
    queueRef.current = null
    cursorRef.current = 0
    loadedPlaylistRef.current = null
    setCurrent(null)
    setIsPlaying(false)
    setError(null)
    blurPlayer('music')
  }, [])

  const registerSlot = useCallback((sourceId: string, element: HTMLDivElement | null) => {
    if (element) slotsRef.current.set(sourceId, element)
    else slotsRef.current.delete(sourceId)
    setSlotVersion((version) => version + 1)
  }, [])

  const subscribePlay = useCallback((listener: () => void) => {
    playListenersRef.current.add(listener)
    return () => {
      playListenersRef.current.delete(listener)
    }
  }, [])

  endedRef.current = () => {
    const queue = queueRef.current
    if (!queue) return

    // En modo playlist YouTube avanza solo al siguiente video. No recargamos
    // para no pisar ese avance; el cursor se sincroniza en `onStateChange`.
    if (modeRef.current === 'playlist') return

    if (queue.tracks.length === 0) return
    if (cursorRef.current + 1 < queue.tracks.length) {
      apply(cursorRef.current + 1)
    } else {
      setIsPlaying(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    loadYouTubeApi()
      .then(() => {
        if (cancelled || !mountRef.current || playerRef.current) return
        const yt = (window as YouTubeWindow).YT
        if (!yt) return

        playerRef.current = new yt.Player(mountRef.current, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            controls: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              readyRef.current = true
              if (pendingRef.current !== null) {
                const pending = pendingRef.current
                pendingRef.current = null
                apply(pending)
              }
            },
            onStateChange: (event) => {
              const data = event.data
              if (data === PLAYING) {
                setIsPlaying(true)
                setError(null)
                // Pausa otros reproductores (la estación en vivo).
                playListenersRef.current.forEach((listener) => listener())
                const player = playerRef.current
                const video = player?.getVideoData()
                const queue = queueRef.current
                const videoId = video?.video_id

                if (videoId) {
                  setCurrent((prev) =>
                    prev && prev.videoId !== videoId ? { ...prev, videoId } : prev,
                  )
                }

                if (!queue) return

                // En modo playlist el orden lo maneja YouTube; sincronizamos el
                // cursor con el índice real para que siguiente/anterior y el
                // contador no se desfasen.
                if (modeRef.current === 'playlist' && player) {
                  const index = player.getPlaylistIndex()
                  if (index >= 0 && index < queue.tracks.length) {
                    const track = queue.tracks[index]
                    if (index !== cursorRef.current) {
                      cursorRef.current = index
                      setCurrent((prev) =>
                        prev
                          ? {
                              ...prev,
                              cursor: index,
                              title: track?.title ?? prev.title,
                              videoId,
                            }
                          : prev,
                      )
                    }
                  } else if (queue.tracks.length === 0 && video?.title) {
                    setCurrent((prev) =>
                      prev ? { ...prev, title: video.title ?? prev.title } : prev,
                    )
                  }
                  return
                }

                if (videoId) {
                  const match = queue.tracks.findIndex((track) => track.videoId === videoId)
                  if (match >= 0 && match !== cursorRef.current) {
                    cursorRef.current = match
                    setCurrent((prev) =>
                      prev
                        ? {
                            ...prev,
                            cursor: match,
                            title: queue.tracks[match].title,
                            videoId,
                          }
                        : prev,
                    )
                  } else if (queue.tracks.length === 0 && video?.title) {
                    setCurrent((prev) =>
                      prev ? { ...prev, title: video.title ?? prev.title } : prev,
                    )
                  }
                }
              } else if (data === PAUSED || data === 0) {
                // `buffering` no cambia el estado: evita parpadeos del botón.
                setIsPlaying(false)
              }
              if (data === 0) endedRef.current()
            },
            onError: (event) => {
              // Si falló la carga de una playlist, la próxima vez volvemos a
              // intentar `loadPlaylist` en lugar de `playVideoAt`.
              loadedPlaylistRef.current = null
              setError(
                event.data === 101 || event.data === 150
                  ? 'No se puede reproducir fuera de YouTube.'
                  : 'No pudimos reproducir este tema.',
              )
              setIsPlaying(false)
            },
          },
        })
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'No pudimos cargar el reproductor de YouTube.',
          )
        }
      })

    return () => {
      cancelled = true
      readyRef.current = false
      pendingRef.current = null
      playerRef.current?.destroy()
      playerRef.current = null
    }
  }, [apply])

  /** Mide el hueco de la tarjeta activa o pasa a la card flotante. */
  const recompute = useCallback(() => {
    const active = currentRef.current
    const slot = active ? slotsRef.current.get(active.sourceId) : undefined
    const onDiscography = locationRef.current.pathname.startsWith('/discografia')

    if (!active) {
      setMode('hidden')
      setShellStyle(HIDDEN_STYLE)
      return
    }

    if (onDiscography && slot) {
      const rect = slot.getBoundingClientRect()
      setMode('docked')
      setShellStyle({
        position: 'absolute',
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
        height: rect.height,
        zIndex: 30,
      })
      return
    }

    setMode('mini')
    setShellStyle(MINI_STYLE)
  }, [])

  useLayoutEffect(() => {
    recompute()
  }, [recompute, current, location.pathname, slotVersion])

  useEffect(() => {
    if (mode !== 'docked') return
    const slot = current ? slotsRef.current.get(current.sourceId) : undefined
    if (!slot) return

    const handleResize = () => recompute()
    window.addEventListener('resize', handleResize)
    const observer = new ResizeObserver(handleResize)
    observer.observe(slot)

    return () => {
      window.removeEventListener('resize', handleResize)
      observer.disconnect()
    }
  }, [mode, current, slotVersion, recompute])

  // El iframe se mantiene montado aunque la card esté oculta: al empezar a
  // sonar el video ya queda visible dentro de la tarjeta o de la card mini.
  const canPrevious = current !== null && current.cursor > 0
  const canNext = current !== null && current.cursor + 1 < current.total

  const value = useMemo<PlayerContextValue>(
    () => ({
      current,
      isPlaying,
      mode,
      error,
      canNext,
      canPrevious,
      play,
      toggle,
      pause,
      stop,
      next,
      previous,
      registerSlot,
      subscribePlay,
    }),
    [
      current,
      isPlaying,
      mode,
      error,
      canNext,
      canPrevious,
      play,
      toggle,
      pause,
      stop,
      next,
      previous,
      registerSlot,
      subscribePlay,
    ],
  )

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {createPortal(<PlayerBar shellStyle={shellStyle} mediaRef={mountRef} />, document.body)}
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext)
  if (!value) throw new Error('usePlayer debe usarse dentro de PlayerProvider.')
  return value
}

/* ------------------------------------------------------------------- card */

const CONTROL =
  'grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-paper transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'
const PLAY_BUTTON =
  'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-ink transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40'
/** Controles de la card plegada: caben en una sola fila de ~32 px. */
const CONTROL_SM =
  'grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-paper transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40'
const CONTROL_SM_PLAY =
  'grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-ink transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40'

function PlayPauseIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1.2" />
      <rect x="14" y="4" width="4" height="16" rx="1.2" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
      <path d="M8 4.5v15l12-7.5z" />
    </svg>
  )
}

function SkipIcon({ direction }: { direction: 'back' | 'forward' }) {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
      <path d={direction === 'back' ? 'M19 5v14L9 12z' : 'M5 5v14l10-7z'} />
      <rect x={direction === 'back' ? 5 : 17} y="5" width="2" height="14" rx="1" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  )
}

function ChevronIcon({ direction }: { direction: 'up' | 'down' }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'up' ? 'M5 12l5-5 5 5' : 'M5 8l5 5 5-5'} />
    </svg>
  )
}

/**
 * El iframe se monta siempre en el mismo nodo: cambiar entre "acoplado" y
 * "card flotante" solo altera clases, así que el video no se recarga ni se
 * corta el audio.
 */
function PlayerBar({
  shellStyle,
  mediaRef,
}: {
  shellStyle: CSSProperties
  mediaRef: RefObject<HTMLDivElement>
}) {
  const {
    mode,
    current,
    isPlaying,
    error,
    canNext,
    canPrevious,
    toggle,
    stop,
    next,
    previous,
  } = usePlayer()

  const focused = useFocusedPlayer()
  const mini = mode === 'mini'
  const { chatOpen, suppressMini, miniOffset } = useFloatingLayout()
  const shellRef = useRef<HTMLDivElement>(null)
  // Al abrir el chat la card se pliega a su barra de controles para dejarle el
  // alto; al cerrarlo vuelve a su tamaño completo. El video de YouTube nunca se
  // toca: solo se pliega nuestro pie.
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => setCollapsed(chatOpen), [chatOpen])
  // La música sigue sonando aunque la card se oculte para dejar sitio al chat.
  const hiddenByChat = mini && chatOpen && suppressMini
  // Con el directo en foco, la card de música se oculta (su audio queda pausado).
  const visible = mode !== 'hidden' && !(mini && focused === 'live') && !hiddenByChat
  useFloatingCardHeight('music', shellRef, mini && focused !== 'live')
  // En ventanas bajas el chat va a la derecha y la card se aparta a su izquierda.
  const style: CSSProperties =
    mini && miniOffset ? { ...shellStyle, right: `calc(0.75rem + ${miniOffset}px)` } : shellStyle

  // Enlace de respaldo: el video actual o, en modo playlist, la lista.
  const watchUrl = current?.videoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(current.videoId)}`
    : current?.playlistId
      ? `https://www.youtube.com/playlist?list=${encodeURIComponent(current.playlistId)}`
      : null

  const shellClasses = [
    mini
      ? 'overflow-hidden rounded-xl border border-line bg-panel/95 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur'
      : 'overflow-hidden rounded-xl border border-line bg-panel',
    visible ? '' : 'pointer-events-none opacity-0',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div ref={shellRef} style={style} aria-hidden={!visible} className={shellClasses}>
      <div className={mini ? 'flex flex-col' : 'h-full w-full'}>
        {/* El iframe es el primer hijo en ambos modos: no se remonta al pasar
            de la tarjeta de la discografía a la card flotante. */}
        <div
          className={
            mini
              ? 'relative aspect-video min-h-[200px] w-full shrink-0 overflow-hidden bg-black'
              : 'relative h-full w-full overflow-hidden bg-ink'
          }
        >
          <div ref={mediaRef} className="h-full w-full" />
        </div>

        {mini && collapsed && (
          <div className="flex items-center gap-1.5 px-2 py-1">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isPlaying ? 'animate-pulse bg-brand' : 'bg-mute'
              }`}
              aria-hidden="true"
            />
            <p
              className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-wide text-paper"
              title={error ? error : current?.title}
            >
              {error ? 'No disponible' : (current?.title ?? 'Reproductor')}
            </p>
            <button
              type="button"
              onClick={toggle}
              disabled={!current}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              title={isPlaying ? 'Pausar' : 'Reproducir'}
              className={CONTROL_SM_PLAY}
            >
              <PlayPauseIcon playing={isPlaying} />
            </button>
            <button
              type="button"
              onClick={next}
              disabled={!current || !canNext}
              aria-label="Tema siguiente"
              title="Tema siguiente"
              className={CONTROL_SM}
            >
              <SkipIcon direction="forward" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Mostrar todos los controles"
              title="Mostrar todos los controles"
              className={CONTROL_SM}
            >
              <ChevronIcon direction="up" />
            </button>
            <button
              type="button"
              onClick={stop}
              aria-label="Cerrar reproductor"
              title="Cerrar reproductor"
              className={CONTROL_SM}
            >
              <CloseIcon />
            </button>
          </div>
        )}

        {mini && !collapsed && (
          <div className="space-y-2 p-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  isPlaying ? 'animate-pulse bg-brand' : 'bg-mute'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-[11px] font-bold uppercase tracking-wide text-paper"
                  title={current?.title}
                >
                  {error ? 'No disponible' : (current?.title ?? 'Reproductor')}
                </p>
                <p className="truncate text-[9px] uppercase tracking-[0.12em] text-mute">
                  {current ? `Tema ${current.cursor + 1} de ${current.total || '—'}` : 'YouTube'}
                </p>
              </div>
            </div>

            {error && (
              <p className="truncate text-[10px] text-red-400" title={error}>
                {error}
              </p>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={previous}
                disabled={!current || !canPrevious}
                aria-label="Tema anterior"
                className={CONTROL}
              >
                <SkipIcon direction="back" />
              </button>
              <button
                type="button"
                onClick={toggle}
                disabled={!current}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                className={PLAY_BUTTON}
              >
                <PlayPauseIcon playing={isPlaying} />
              </button>
              <button
                type="button"
                onClick={next}
                disabled={!current || !canNext}
                aria-label="Tema siguiente"
                className={CONTROL}
              >
                <SkipIcon direction="forward" />
              </button>

              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-line px-3 text-[10px] font-bold uppercase tracking-wide text-mute transition-colors hover:border-brand hover:text-brand"
                >
                  Ver en YouTube ↗
                </a>
              )}

              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Ocultar controles"
                title="Ocultar controles"
                className={`${CONTROL} ml-auto`}
              >
                <ChevronIcon direction="down" />
              </button>

              <button
                type="button"
                onClick={stop}
                aria-label="Cerrar reproductor"
                title="Cerrar reproductor"
                className={CONTROL}
              >
                <CloseIcon />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
