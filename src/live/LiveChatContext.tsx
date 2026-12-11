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
import { liveChatUrl, liveWatchUrl } from '../lib/live'
import { usePlayer } from '../player/PlayerContext'
import { useLiveConfig } from './useLiveConfig'

const DOCKED_PATH = '/en-vivo'

/** Alto aproximado para tres mensajes visibles. */
const COMPACT_HEIGHT = '18rem'
/** Alto aproximado para ocho mensajes visibles. */
const EXPANDED_HEIGHT = '34rem'
/** La card mini del reproductor mide 3.5rem; se deja medio rem de separación. */
const MINI_PLAYER_BOTTOM = 'calc(0.75rem + env(safe-area-inset-bottom, 0px) + 4.75rem)'
const FLOATING_BOTTOM = 'calc(0.75rem + env(safe-area-inset-bottom, 0px))'

interface LiveChatContextValue {
  /** Hay un directo configurado y el chat está habilitado. */
  available: boolean
  /** Card flotante abierta desde la cabecera. */
  open: boolean
  /** `true` para 8 líneas; `false` para 3 líneas. */
  expanded: boolean
  /** El chat está acoplado en `/en-vivo`. */
  docked: boolean
  toggle: () => void
  close: () => void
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
  const { data } = useLiveConfig()

  const docked = location.pathname === DOCKED_PATH
  const available = Boolean(data?.enabled && data.chat && data.videoId)

  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(docked)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const [shellStyle, setShellStyle] = useState<CSSProperties | null>(null)

  const visible = available && (docked || open)

  // En /en-vivo arranca acoplado y ampliado; si se sale de la página con el
  // chat a la vista, sigue abierto como card flotante compacta. Fuera de la
  // página la card solo aparece al pulsar el botón de la cabecera.
  const wasDocked = useRef(docked)
  useEffect(() => {
    if (wasDocked.current && !docked) setOpen(true)
    wasDocked.current = docked
    setExpanded(docked)
  }, [docked])

  const registerSlot = useCallback((element: HTMLDivElement | null) => {
    setSlot(element)
  }, [])

  const recompute = useCallback(() => {
    if (!visible) {
      setShellStyle(null)
      return
    }

    if (docked) {
      if (!slot) {
        setShellStyle(null)
        return
      }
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

    setShellStyle({
      position: 'fixed',
      right: '0.75rem',
      bottom: playerMode === 'mini' ? MINI_PLAYER_BOTTOM : FLOATING_BOTTOM,
      width: 'min(22rem, calc(100vw - 1.5rem))',
      height: expanded
        ? `min(${EXPANDED_HEIGHT}, calc(100vh - ${
            playerMode === 'mini' ? '10.5rem' : '7rem'
          }))`
        : COMPACT_HEIGHT,
      zIndex: 60,
    })
  }, [docked, expanded, playerMode, slot, visible])

  useLayoutEffect(() => {
    recompute()
  }, [recompute])

  // El slot cambia de tamaño al colapsar/expandir o al redimensionar la
  // ventana; se vuelve a medir para mantener el iframe encima.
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

  const toggle = useCallback(() => {
    setOpen((value) => !value)
    setExpanded(false)
  }, [])

  const close = useCallback(() => setOpen(false), [])
  const toggleExpanded = useCallback(() => setExpanded((value) => !value), [])

  const value = useMemo<LiveChatContextValue>(
    () => ({
      available,
      open,
      expanded,
      docked,
      toggle,
      close,
      toggleExpanded,
      registerSlot,
    }),
    [available, open, expanded, docked, toggle, close, toggleExpanded, registerSlot],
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
              docked ? '' : 'shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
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

  useEffect(() => {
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
