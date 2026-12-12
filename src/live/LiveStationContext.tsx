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
import { Link, useLocation } from 'react-router-dom'
import { livePlayerErrorMessage, liveWatchUrl } from '../lib/live'
import {
  YT_PAUSED,
  YT_PLAYING,
  loadYouTubeApi,
  youtubeThumbnail,
  type YTPlayer,
  type YouTubeWindow,
} from '../lib/youtube'
import { usePlayer } from '../player/PlayerContext'
import { useLiveConfig } from './useLiveConfig'

const DOCKED_PATH = '/en-vivo'

/** Debajo de la cabecera; deja margen con el borde inferior de la ventana. */
const BASE_BOTTOM = '0.75rem + env(safe-area-inset-bottom, 0px)'
/** Altura de la card mini de música más su separación. */
const MUSIC_CARD_HEIGHT = '4.75rem'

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

interface LiveStationContextValue {
  /** Hay un directo configurado. */
  available: boolean
  /** La ruta actual es `/en-vivo`. */
  docked: boolean
  /** El usuario ya arrancó la estación (aunque esté en pausa). */
  started: boolean
  playing: boolean
  ready: boolean
  error: string | null
  /** La card mini se muestra fuera de `/en-vivo`. */
  mini: boolean
  play: () => void
  pause: () => void
  toggle: () => void
  /** Detiene y oculta la estación; al volver a `/en-vivo` queda el póster. */
  stop: () => void
  registerSlot: (element: HTMLDivElement | null) => void
}

const LiveStationContext = createContext<LiveStationContextValue | null>(null)

/**
 * Un solo reproductor de YouTube para el directo en toda la app. El iframe vive
 * en un portal sobre `body`, así que sigue sonando al cambiar de ruta. En
 * `/en-vivo` se acopla al hueco del video; fuera de ahí queda una card mini con
 * pausa/play y un acceso para volver.
 */
export function LiveStationProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const {
    pause: pauseMusic,
    subscribePlay,
    mode: playerMode,
    videoOpen,
  } = usePlayer()
  const { data } = useLiveConfig()

  const docked = location.pathname === DOCKED_PATH
  const videoId = data?.videoId ?? null
  const available = Boolean(data?.enabled && videoId)

  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const [shellStyle, setShellStyle] = useState<CSSProperties>(HIDDEN_STYLE)

  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const readyRef = useRef(false)
  const pendingPlayRef = useRef(false)

  // El reproductor se crea solo cuando el usuario pulsa play; a partir de ahí
  // se mantiene montado aunque cambie de ruta.
  useEffect(() => {
    if (!started || !available || !videoId) return

    let cancelled = false
    setReady(false)
    setError(null)

    loadYouTubeApi()
      .then(() => {
        if (cancelled || !mountRef.current || playerRef.current) return
        const yt = (window as YouTubeWindow).YT
        if (!yt) return

        playerRef.current = new yt.Player(mountRef.current, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            autoplay: 0,
            controls: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return
              readyRef.current = true
              setReady(true)
              if (pendingPlayRef.current) {
                pendingPlayRef.current = false
                playerRef.current?.playVideo()
              }
            },
            onStateChange: (event) => {
              if (cancelled) return
              if (event.data === YT_PLAYING) {
                setPlaying(true)
                setError(null)
                // Dos audios a la vez: la música del club se pausa.
                pauseMusic()
              } else if (event.data === YT_PAUSED || event.data === 0) {
                setPlaying(false)
              }
            },
            onError: (event) => {
              if (cancelled) return
              readyRef.current = true
              setReady(true)
              setPlaying(false)
              setError(livePlayerErrorMessage(event.data))
            },
          },
        })
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        readyRef.current = true
        setReady(true)
        setError(
          cause instanceof Error
            ? cause.message
            : 'No pudimos cargar el reproductor de YouTube.',
        )
      })

    return () => {
      cancelled = true
      readyRef.current = false
      pendingPlayRef.current = false
      try {
        playerRef.current?.destroy()
      } catch {
        // El player puede no haberse creado si el script de YouTube falló.
      }
      playerRef.current = null
    }
  }, [available, pauseMusic, started, videoId])

  // Si arranca la música, el directo se pausa para no superponer audios.
  useEffect(
    () =>
      subscribePlay(() => {
        playerRef.current?.pauseVideo()
      }),
    [subscribePlay],
  )

  const play = useCallback(() => {
    if (!available) return
    setStarted(true)
    const player = playerRef.current
    if (player && readyRef.current) player.playVideo()
    else pendingPlayRef.current = true
  }, [available])

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo()
  }, [])

  const toggle = useCallback(() => {
    if (!started) {
      play()
      return
    }
    const player = playerRef.current
    if (!player) {
      pendingPlayRef.current = true
      return
    }
    if (player.getPlayerState() === YT_PLAYING) player.pauseVideo()
    else player.playVideo()
  }, [play, started])

  const stop = useCallback(() => {
    setStarted(false)
    setPlaying(false)
  }, [])

  const registerSlot = useCallback((element: HTMLDivElement | null) => {
    setSlot(element)
  }, [])

  const mini = available && started && !docked

  const recompute = useCallback(() => {
    if (!available) {
      setShellStyle(HIDDEN_STYLE)
      return
    }

    if (docked) {
      // Mientras el hueco se registra se conserva el estilo anterior para no
      // desmontar ni recargar el iframe.
      if (!slot) return
      const rect = slot.getBoundingClientRect()
      setShellStyle({
        position: 'absolute',
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
        height: rect.height,
        zIndex: 35,
      })
      return
    }

    if (!started) {
      setShellStyle(HIDDEN_STYLE)
      return
    }

    // La card mini se apila sobre la del reproductor de música; si el video de
    // esa card está desplegado, se sube por encima del dropup.
    const musicOffset =
      playerMode === 'mini' ? (videoOpen ? '16.25rem' : MUSIC_CARD_HEIGHT) : '0rem'

    setShellStyle({
      position: 'fixed',
      right: '0.75rem',
      bottom: `calc(${BASE_BOTTOM} + ${musicOffset})`,
      width: 'min(19rem, calc(100vw - 1.5rem))',
      zIndex: 60,
    })
  }, [available, docked, playerMode, slot, started, videoOpen])

  useLayoutEffect(() => {
    recompute()
  }, [recompute])

  useEffect(() => {
    if (!docked || !slot) return
    const handleResize = () => recompute()
    window.addEventListener('resize', handleResize)
    const observer = new ResizeObserver(handleResize)
    observer.observe(slot)
    return () => {
      window.removeEventListener('resize', handleResize)
      observer.disconnect()
    }
  }, [docked, slot, recompute])

  const value = useMemo<LiveStationContextValue>(
    () => ({
      available,
      docked,
      started,
      playing,
      ready,
      error,
      mini,
      play,
      pause,
      toggle,
      stop,
      registerSlot,
    }),
    [
      available,
      docked,
      started,
      playing,
      ready,
      error,
      mini,
      play,
      pause,
      toggle,
      stop,
      registerSlot,
    ],
  )

  return (
    <LiveStationContext.Provider value={value}>
      {children}
      {available &&
        videoId &&
        createPortal(
          <LiveStationBar
            shellStyle={shellStyle}
            mediaRef={mountRef}
            videoId={videoId}
            title={data?.title ?? 'Estación del club'}
          />,
          document.body,
        )}
    </LiveStationContext.Provider>
  )
}

export function useLiveStation(): LiveStationContextValue {
  const value = useContext(LiveStationContext)
  if (!value) throw new Error('useLiveStation debe usarse dentro de LiveStationProvider.')
  return value
}

/** Hueco que reserva la página `/en-vivo` para el video acoplado. */
export function LivePlayerSlot() {
  const { registerSlot } = useLiveStation()
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    registerSlot(ref.current)
    return () => registerSlot(null)
  }, [registerSlot])

  return <div ref={ref} aria-hidden="true" className="aspect-video w-full" />
}

/* --------------------------------------------------------------------- card */

const CONTROL =
  'grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-paper transition-colors hover:border-brand hover:text-brand'
const PLAY_BUTTON =
  'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-ink transition-colors hover:bg-white'

/**
 * El nodo del iframe se mantiene siempre en el mismo lugar del árbol. Cambiar
 * entre acoplado y mini solo altera clases y hermanos condicionales, así que el
 * video no se recarga ni se corta el audio.
 */
function LiveStationBar({
  shellStyle,
  mediaRef,
  videoId,
  title,
}: {
  shellStyle: CSSProperties
  mediaRef: RefObject<HTMLDivElement>
  videoId: string
  title: string
}) {
  const { docked, started, playing, ready, error, play, toggle, stop } = useLiveStation()
  const mini = !docked
  const visible = docked || started

  const shellClasses = [
    mini
      ? 'w-[19rem] max-w-[calc(100vw_-_1.5rem)] rounded-xl border border-line bg-panel/95 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur'
      : 'overflow-hidden rounded-xl border border-line bg-ink',
    visible ? '' : 'pointer-events-none opacity-0',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      id={mini ? 'liveStationMini' : 'liveStationPanel'}
      style={shellStyle}
      aria-hidden={!visible}
      className={shellClasses}
    >
      <div className={mini ? 'flex items-center gap-2.5 p-2' : 'h-full w-full'}>
        <div
          className={
            mini
              ? 'player-video-hidden relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-line bg-black'
              : 'relative h-full w-full overflow-hidden bg-black'
          }
        >
          <div ref={mediaRef} className="h-full w-full" />

          {mini ? (
            <span className="absolute inset-0 block" aria-hidden="true">
              <img
                src={youtubeThumbnail(videoId, 'mqdefault')}
                alt=""
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 grid place-items-center bg-ink/50">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    playing ? 'animate-pulse bg-brand' : 'bg-mute'
                  }`}
                />
              </span>
            </span>
          ) : (
            !started && (
              <button
                type="button"
                onClick={play}
                className="absolute inset-0 grid place-items-center overflow-hidden bg-ink text-center"
                aria-label={`Reproducir ${title}`}
              >
                <img
                  src={youtubeThumbnail(videoId, 'maxresdefault')}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-35"
                  onError={(event) => {
                    const image = event.currentTarget
                    if (image.dataset.fallback) return
                    image.dataset.fallback = '1'
                    image.src = youtubeThumbnail(videoId, 'hqdefault')
                  }}
                />
                <span className="relative flex flex-col items-center gap-3">
                  <span className="grid h-16 w-16 place-items-center rounded-full bg-brand text-ink shadow-2xl">
                    <PlayIcon />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-paper">
                    Reproducir estación
                  </span>
                </span>
              </button>
            )
          )}

          {started && !ready && !error && (
            <div className="absolute inset-0 grid place-items-center bg-ink/80">
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-brand" />
              <span className="sr-only">Cargando transmisión…</span>
            </div>
          )}

          {error && !mini && (
            <div className="absolute inset-0 grid place-items-center bg-ink/95 p-4 text-center">
              <div className="max-w-xs space-y-2">
                <p role="alert" className="text-xs text-mute">
                  {error}
                </p>
                <a
                  href={liveWatchUrl(videoId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block rounded-md bg-brand px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-white"
                >
                  Ver en YouTube ↗
                </a>
              </div>
            </div>
          )}
        </div>

        {mini && visible && (
          <>
            <div className="min-w-0 flex-1">
              {error ? (
                <p
                  className="truncate text-[10px] font-bold uppercase tracking-wide text-red-400"
                  title={error}
                >
                  {error}
                </p>
              ) : (
                <>
                  <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
                    {playing ? 'En vivo' : 'Estación en pausa'}
                  </p>
                  <p
                    className="truncate text-[11px] font-bold uppercase tracking-wide text-paper"
                    title={title}
                  >
                    {title}
                  </p>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={toggle}
                aria-label={playing ? 'Pausar la estación' : 'Reproducir la estación'}
                title={playing ? 'Pausar la estación' : 'Reproducir la estación'}
                className={PLAY_BUTTON}
              >
                {playing ? <PauseIcon /> : <PlayIcon size={13} />}
              </button>
              <Link
                to="/en-vivo"
                aria-label="Volver a la estación en vivo"
                title="Volver a la estación en vivo"
                className={CONTROL}
              >
                <ExpandIcon />
              </Link>
              <button
                type="button"
                onClick={stop}
                aria-label="Cerrar la estación"
                title="Cerrar la estación"
                className={CONTROL}
              >
                <CloseIcon />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function PlayIcon({ size = 26 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 4.5v15l12-7.5z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1.2" />
      <rect x="14" y="4" width="4" height="16" rx="1.2" />
    </svg>
  )
}

function ExpandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="13"
      height="13"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  )
}
