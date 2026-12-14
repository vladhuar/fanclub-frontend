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
import { useFloatingCardHeight, useFloatingLayout } from '../lib/floatingLayout'
import { blurPlayer, focusPlayer, useFocusedPlayer } from '../lib/mediaFocus'
import {
  YT_PAUSED,
  YT_PLAYING,
  loadYouTubeApi,
  type YTPlayer,
  type YouTubeWindow,
} from '../lib/youtube'
import { usePlayer } from '../player/PlayerContext'
import { useLiveConfig } from './useLiveConfig'

const DOCKED_PATH = '/en-vivo'

/** Debajo de la cabecera; deja margen con el borde inferior de la ventana. */
const BASE_BOTTOM = '0.75rem + env(safe-area-inset-bottom, 0px)'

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
 * el video visible, pausa/play y un acceso para volver.
 */
export function LiveStationProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const {
    pause: pauseMusic,
    subscribePlay,
  } = usePlayer()
  const { data } = useLiveConfig()
  const focused = useFocusedPlayer()

  const docked = location.pathname === DOCKED_PATH
  const videoId = data?.videoId ?? null
  const available = Boolean(data?.enabled && videoId)

  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const [shellStyle, setShellStyle] = useState<CSSProperties>(HIDDEN_STYLE)

  /**
   * En `/en-vivo` el reproductor existe desde el principio para que el usuario
   * pulse el **play nativo de YouTube**. Así el navegador registra un gesto
   * real y permite que el audio siga en segundo plano. Fuera de la página solo
   * se mantiene si ya se había iniciado (o si venía sonando al navegar).
   */
  const shouldLoad = available && Boolean(videoId) && (docked || started)

  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const readyRef = useRef(false)
  const pendingPlayRef = useRef(false)

  // El reproductor se crea solo cuando el usuario pulsa play; a partir de ahí
  // se mantiene montado aunque cambie de ruta.
  useEffect(() => {
    if (!shouldLoad || !videoId) return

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
                // Desde este momento la estación acompaña al usuario fuera de
                // `/en-vivo` (card mini) sin recargar el iframe.
                setStarted(true)
                setPlaying(true)
                setError(null)
                focusPlayer('live')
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
  }, [pauseMusic, shouldLoad, videoId])

  // Si arranca la música, el directo se pausa para no superponer audios.
  useEffect(
    () =>
      subscribePlay(() => {
        playerRef.current?.pauseVideo()
      }),
    [subscribePlay],
  )

  // El foco decide qué card mini se ve: al pasar a la música se pausa el
  // directo, y al volver al directo se pausa la música.
  useEffect(() => {
    if (focused === 'music') playerRef.current?.pauseVideo()
    else if (focused === 'live') pauseMusic()
  }, [focused, pauseMusic])

  const play = useCallback(() => {
    if (!available) return
    focusPlayer('live')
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
    pendingPlayRef.current = false
    try {
      playerRef.current?.stopVideo()
    } catch {
      // El player puede no estar listo todavía.
    }
    setStarted(false)
    setPlaying(false)
    setError(null)
    blurPlayer('live')
  }, [])

  const registerSlot = useCallback((element: HTMLDivElement | null) => {
    setSlot(element)
  }, [])

  // La card mini no se muestra cuando el foco está en la música.
  const mini = available && started && !docked && focused !== 'music'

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

    // La música tiene el foco: la card del directo se oculta.
    if (!started || focused === 'music') {
      setShellStyle(HIDDEN_STYLE)
      return
    }

    setShellStyle({
      position: 'fixed',
      right: '0.75rem',
      bottom: `calc(${BASE_BOTTOM})`,
      // Mismo ancho que la card de música: el video se queda en 216 px y
      // YouTube mantiene sus controles normales.
      width: 'min(24rem, calc(100% - 1.5rem))',
      zIndex: 60,
    })
  }, [available, docked, focused, slot, started])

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

  return (
    <div ref={ref} aria-hidden="true" className="aspect-video min-h-[200px] w-full" />
  )
}

/* --------------------------------------------------------------------- card */

const CONTROL =
  'grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-paper transition-colors hover:border-brand hover:text-brand'
const PLAY_BUTTON =
  'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-ink transition-colors hover:bg-white'
/** Controles de la card plegada: caben en una sola fila de ~32 px. */
const CONTROL_SM =
  'grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-paper transition-colors hover:border-brand hover:text-brand'
const CONTROL_SM_PLAY =
  'grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-ink transition-colors hover:bg-white'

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
  const { docked, mini, playing, ready, error, toggle, stop } = useLiveStation()
  const { chatOpen, suppressMini, miniOffset } = useFloatingLayout()
  // `mini` (del contexto) indica si la card flotante se ve; el diseño de la
  // card depende solo de la ruta, no del foco.
  const asMini = !docked
  // El audio sigue sonando aunque la card se oculte para dejar sitio al chat.
  const hiddenByChat = asMini && chatOpen && suppressMini
  const visible = (docked || mini) && !hiddenByChat
  const shellRef = useRef<HTMLDivElement>(null)
  useFloatingCardHeight('live', shellRef, asMini && mini)
  // Al abrir el chat la card se pliega a su barra de controles para dejarle el
  // alto; al cerrarlo vuelve a su tamaño completo. El video de YouTube nunca se
  // toca: solo se pliega nuestro pie, igual que en la card de música.
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => setCollapsed(chatOpen), [chatOpen])
  // En ventanas bajas el chat va a la derecha y la card se aparta a su izquierda.
  const style: CSSProperties =
    asMini && miniOffset ? { ...shellStyle, right: `calc(0.75rem + ${miniOffset}px)` } : shellStyle

  const shellClasses = [
    asMini
      ? 'overflow-hidden rounded-xl border border-line bg-panel/95 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur'
      : 'overflow-hidden rounded-xl border border-line bg-ink',
    visible ? '' : 'pointer-events-none opacity-0',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      id={asMini ? 'liveStationMini' : 'liveStationPanel'}
      ref={shellRef}
      style={style}
      aria-hidden={!visible}
      className={shellClasses}
    >
      <div className={asMini ? 'flex flex-col' : 'h-full w-full'}>
        {/* El iframe siempre es el primer hijo: no se remonta al cambiar de modo. */}
        <div
          className={
            asMini
              ? 'relative aspect-video min-h-[200px] w-full shrink-0 overflow-hidden bg-black'
              : 'relative h-full w-full overflow-hidden bg-black'
          }
        >
          <div ref={mediaRef} className="h-full w-full" />
        </div>

        {asMini && collapsed && (
          <div className="flex items-center gap-1.5 px-2 py-1">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                playing ? 'animate-pulse bg-brand' : 'bg-mute'
              }`}
              aria-hidden="true"
            />
            <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
              {error
                ? 'No disponible'
                : !ready
                  ? 'Cargando…'
                  : playing
                    ? 'En vivo'
                    : 'En pausa'}
            </p>
            <p
              className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-wide text-paper"
              title={title}
            >
              {title}
            </p>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? 'Pausar la estación' : 'Reproducir la estación'}
              title={playing ? 'Pausar la estación' : 'Reproducir la estación'}
              className={CONTROL_SM_PLAY}
            >
              {playing ? <PauseIcon size={11} /> : <PlayIcon size={11} />}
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
              aria-label="Cerrar la estación"
              title="Cerrar la estación"
              className={CONTROL_SM}
            >
              <CloseIcon />
            </button>
          </div>
        )}

        {asMini && !collapsed && (
          <div className="space-y-2 p-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  playing ? 'animate-pulse bg-brand' : 'bg-mute'
                }`}
                aria-hidden="true"
              />
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
                {error
                  ? 'No disponible'
                  : !ready
                    ? 'Cargando…'
                    : playing
                      ? 'En vivo'
                      : 'Estación en pausa'}
              </p>
              <p
                className="ml-auto min-w-0 truncate text-[11px] font-bold uppercase tracking-wide text-paper"
                title={title}
              >
                {title}
              </p>
            </div>

            {error && (
              <p className="truncate text-[10px] text-red-400" title={error}>
                {error}
              </p>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggle}
                aria-label={playing ? 'Pausar la estación' : 'Reproducir la estación'}
                title={playing ? 'Pausar la estación' : 'Reproducir la estación'}
                className={PLAY_BUTTON}
              >
                {playing ? <PauseIcon /> : <PlayIcon size={13} />}
              </button>

              <a
                href={liveWatchUrl(videoId)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-line px-3 text-[10px] font-bold uppercase tracking-wide text-mute transition-colors hover:border-brand hover:text-brand"
              >
                Ver en YouTube ↗
              </a>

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
          </div>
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

function PauseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="6" y="4" width="4" height="16" rx="1.2" />
      <rect x="14" y="4" width="4" height="16" rx="1.2" />
    </svg>
  )
}

/** Chevron para plegar/desplegar el pie de la card mini. */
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
