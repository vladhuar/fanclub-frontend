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
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useFocusedPlayer } from '../lib/mediaFocus'
import { liveChatUrl, liveWatchUrl } from '../lib/live'
import { usePlayer } from '../player/PlayerContext'
import { useLiveConfig } from './useLiveConfig'
import { useLiveStation } from './LiveStationContext'

const DOCKED_PATH = '/en-vivo'

/**
 * YouTube impone un mínimo de 320 px dentro del iframe del chat; la card suma
 * la cabecera, así que 24 rem garantizan que el campo de escritura se vea.
 */
const COMPACT_HEIGHT = '24rem'
/** Alto aproximado para ocho mensajes visibles. */
const EXPANDED_HEIGHT = '34rem'
const BASE_BOTTOM = '0.75rem + env(safe-area-inset-bottom, 0px)'
/** Alto aproximado de la card mini de música o del directo (video 200 + pie). */
const MINI_CARD_HEIGHT = '19.5rem'

interface LiveChatContextValue {
  /** Hay un directo configurado y el chat está habilitado. */
  available: boolean
  /** Card flotante abierta. En `/en-vivo` significa que el chat está separado. */
  open: boolean
  /** `true` para el alto ampliado; `false` para el compacto con campo de escritura. */
  expanded: boolean
  /** El chat está acoplado en `/en-vivo`. */
  attached: boolean
  /** La ruta actual es `/en-vivo`. */
  docked: boolean
  toggle: () => void
  close: () => void
  /** Saca el chat de la página y lo deja flotante. */
  float: () => void
  /** Devuelve el chat flotante a su columna en `/en-vivo`. */
  dock: () => void
  toggleExpanded: () => void
  registerSlot: (element: HTMLDivElement | null) => void
}

const LiveChatContext = createContext<LiveChatContextValue | null>(null)

/**
 * Un solo iframe de chat para toda la app. Vive en un portal sobre `body`, así
 * no se recarga al cambiar de ruta: en `/en-vivo` se acopla al hueco de la
 * página y fuera de ahí se vuelve una card flotante compacta.
 */
export function LiveChatProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { mode: playerMode } = usePlayer()
  const { mini: liveMini } = useLiveStation()
  const { data } = useLiveConfig()
  const focused = useFocusedPlayer()

  const docked = location.pathname === DOCKED_PATH
  const available = Boolean(data?.enabled && data.chat && data.videoId)

  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(docked)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const [shellStyle, setShellStyle] = useState<CSSProperties | null>(null)

  /** En `/en-vivo` el chat vive en su columna salvo que se haya separado. */
  const attached = available && docked && !open
  const visible = available && (docked || open)

  // En /en-vivo el chat pertenece a la página salvo que el usuario lo separe
  // con el botón "Chat flotante". Al salir de la página sigue flotante; al
  // volver se acopla de nuevo automáticamente.
  useEffect(() => {
    setExpanded(docked)
    if (docked) setOpen(false)
  }, [docked])

  // En móvil el chat flotante taparía el video: se vuelve a acoplar.
  useEffect(() => {
    if (!docked || !open) return
    const media = window.matchMedia('(max-width: 767px)')
    const dockOnMobile = () => {
      if (media.matches) setOpen(false)
    }
    dockOnMobile()
    media.addEventListener('change', dockOnMobile)
    return () => media.removeEventListener('change', dockOnMobile)
  }, [docked, open])

  const registerSlot = useCallback((element: HTMLDivElement | null) => {
    setSlot(element)
  }, [])

  const recompute = useCallback(() => {
    if (!visible) {
      setShellStyle(null)
      return
    }

    if (docked && !open) {
      // Mientras el hueco se registra se conserva el estilo anterior: así el
      // iframe no se desmonta ni recarga al volver a acoplar el chat.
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

    // Solo hay una card mini visible: la del reproductor que tiene el foco
    // (música o directo). El chat se apila encima de esa, no de las dos.
    const musicMini = playerMode === 'mini' && focused !== 'live'
    const hasMini = musicMini || liveMini

    // Si hay reproductor mini y chat flotante en móvil (<768px), ajusta alturas para que quepan los dos.
    // El chat ocupa la mayor parte y el reproductor se fija abajo a la derecha.
    if (playerMode === 'mini' && !docked && window.innerWidth < 768) {
      setShellStyle({
        position: 'fixed',
        right: '1rem',
        bottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
        width: 'calc(100vw - 2rem)',
        height: `min(${expanded ? EXPANDED_HEIGHT : COMPACT_HEIGHT}, calc(100dvh - 4.5rem))`,
        zIndex: 65,
      })
      return
    }

    setShellStyle({
      position: 'fixed',
      right: '0.75rem',
      bottom: `calc(${BASE_BOTTOM} + ${hasMini ? MINI_CARD_HEIGHT : '0rem'})`,
      width: 'min(22rem, calc(100vw - 1.5rem))',
      height: `min(${expanded ? EXPANDED_HEIGHT : COMPACT_HEIGHT}, calc(100vh - ${
        hasMini ? '21rem' : '7rem'
      }))`,
      zIndex: 60,
    })
  }, [docked, expanded, focused, liveMini, open, playerMode, slot, visible])

  useLayoutEffect(() => {
    recompute()
  }, [recompute])

  // El slot cambia de tamaño al colapsar/expandir o al redimensionar la
  // ventana; se vuelve a medir para mantener el iframe encima.
  useEffect(() => {
    if (!docked || open || !slot) return
    const handleResize = () => recompute()
    window.addEventListener('resize', handleResize)
    const observer = new ResizeObserver(handleResize)
    observer.observe(slot)
    return () => {
      window.removeEventListener('resize', handleResize)
      observer.disconnect()
    }
  }, [docked, open, slot, recompute])

  const toggle = useCallback(() => {
    setOpen((value) => !value)
    setExpanded(false)
  }, [])

  const close = useCallback(() => setOpen(false), [])

  /** Separa el chat de la columna del directo y lo deja flotante y compacto. */
  const float = useCallback(() => {
    setOpen(true)
    setExpanded(false)
  }, [])

  /** Vuelve a colocar el chat junto al video, ampliado. */
  const dock = useCallback(() => {
    setOpen(false)
    setExpanded(true)
  }, [])

  const toggleExpanded = useCallback(() => setExpanded((value) => !value), [])

  const value = useMemo<LiveChatContextValue>(
    () => ({
      available,
      open,
      expanded,
      attached,
      docked,
      toggle,
      close,
      float,
      dock,
      toggleExpanded,
      registerSlot,
    }),
    [
      available,
      open,
      expanded,
      attached,
      docked,
      toggle,
      close,
      float,
      dock,
      toggleExpanded,
      registerSlot,
    ],
  )

  const videoId = data?.videoId ?? null
  const hostname = typeof window === 'undefined' ? '' : window.location.hostname

  return (
    <LiveChatContext.Provider value={value}>
      {children}
      {visible &&
        videoId &&
        shellStyle &&
        createPortal(
          <aside
            id="liveChatPanel"
            style={shellStyle}
            aria-label="Chat en vivo de YouTube"
            className={`flex flex-col overflow-hidden rounded-xl border border-line bg-panel ${
              open ? 'shadow-[0_12px_32px_rgba(0,0,0,0.45)]' : ''
            }`}
          >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                Chat en vivo
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleExpanded}
                  aria-label={expanded ? 'Reducir chat' : 'Ampliar chat'}
                  title={expanded ? 'Reducir chat' : 'Ampliar chat'}
                  className="grid h-7 w-7 place-items-center rounded-md border border-line text-mute transition-colors hover:border-brand hover:text-brand"
                >
                  {expanded ? <ChevronIcon direction="down" /> : <ChevronIcon direction="up" />}
                </button>
                <a
                  href={liveWatchUrl(videoId)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Abrir en YouTube"
                  title="Abrir en YouTube"
                  className="grid h-7 w-7 place-items-center rounded-md border border-line text-[11px] text-mute transition-colors hover:border-brand hover:text-brand"
                >
                  ↗
                </a>
                {docked && open && (
                  <button
                    type="button"
                    onClick={dock}
                    aria-label="Acoplar chat"
                    title="Acoplar chat"
                    className="grid h-7 w-7 place-items-center rounded-md border border-line text-mute transition-colors hover:border-brand hover:text-brand"
                  >
                    <DockIcon />
                  </button>
                )}
                {!docked && (
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Cerrar chat"
                    title="Cerrar chat"
                    className="grid h-7 w-7 place-items-center rounded-md border border-line text-sm text-mute transition-colors hover:border-brand hover:text-brand"
                  >
                    ×
                  </button>
                )}
              </div>
            </header>

            <div className="relative min-h-0 flex-1">
              <iframe
                src={liveChatUrl(videoId, hostname)}
                title="Chat en vivo de YouTube"
                className="absolute inset-0 h-full w-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </aside>,
          document.body,
        )}
    </LiveChatContext.Provider>
  )
}

export function useLiveChat(): LiveChatContextValue {
  const value = useContext(LiveChatContext)
  if (!value) throw new Error('useLiveChat debe usarse dentro de LiveChatProvider.')
  return value
}

/** Hueco que reserva la página `/en-vivo` para el chat acoplado. */
export function LiveChatSlot() {
  const { expanded, registerSlot } = useLiveChat()
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    registerSlot(ref.current)
    return () => registerSlot(null)
  }, [registerSlot])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={expanded ? 'h-[60vh] md:h-[34rem]' : 'h-[18rem]'}
    />
  )
}

function ChevronIcon({ direction }: { direction: 'up' | 'down' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'up' ? 'm6 15 6-6 6 6' : 'm6 9 6 6-6-6'} />
    </svg>
  )
}

/** Icono de panel lateral: devuelve el chat a su columna del directo. */
function DockIcon() {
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
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M14 4v16" />
    </svg>
  )
}
