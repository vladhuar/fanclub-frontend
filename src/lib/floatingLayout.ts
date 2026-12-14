import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

/**
 * Medidas compartidas por las cards flotantes (música, directo y chat).
 *
 * El chat y las cards mini se dibujan en portales sobre `body` con
 * `position: fixed`, así que necesitan saber cuánto ocupa el otro para no
 * taparse ni robarse el alto. Cada card publica su altura real aquí y el chat
 * decide con ese dato, sin constantes inventadas ni imports circulares
 * (`LiveChatContext` importa `usePlayer`, así que el reproductor no puede
 * importar el contexto del chat).
 */

/** Separación entre cards y con los bordes de la ventana. */
export const FLOATING_GAP = 12
/** Ancho de la card mini (24rem). */
export const MINI_CARD_WIDTH = 384
/** Ancho del chat flotante en escritorio (22rem). */
export const CHAT_WIDTH = 352
/** Debajo de este ancho el chat es una hoja de ancho completo. */
export const NARROW_VIEWPORT = 768
/**
 * Alto mínimo del panel del chat para que YouTube pinte el campo de escritura
 * y la línea legal. Medido con iframes del chat real: por debajo de ~400 px el
 * input queda fuera del recorte.
 */
export const CHAT_MIN_HEIGHT = 416
/** Alto cómodo con el chat reducido. */
export const CHAT_COMFORT_HEIGHT = 416
/** Alto con el chat ampliado. */
export const CHAT_MAX_HEIGHT = 544

interface FloatingSnapshot {
  /** Alto real de la card mini visible (0 si no hay ninguna). */
  miniHeight: number
  /** Hay un reproductor en modo mini. */
  miniVisible: boolean
  /** El chat flotante está abierto. */
  chatOpen: boolean
  /** El chat necesita todo el alto: la card mini se oculta mientras esté abierto. */
  suppressMini: boolean
}

const EMPTY: FloatingSnapshot = {
  miniHeight: 0,
  miniVisible: false,
  chatOpen: false,
  suppressMini: false,
}

let snapshot: FloatingSnapshot = EMPTY
const heights = new Map<string, number>()
let chatOpen = false
let suppressMini = false
const listeners = new Set<() => void>()

function publish() {
  let miniHeight = 0
  heights.forEach((value) => {
    if (value > miniHeight) miniHeight = value
  })
  const next: FloatingSnapshot = {
    miniHeight,
    miniVisible: miniHeight > 0,
    chatOpen,
    suppressMini,
  }
  if (
    next.miniHeight === snapshot.miniHeight &&
    next.miniVisible === snapshot.miniVisible &&
    next.chatOpen === snapshot.chatOpen &&
    next.suppressMini === snapshot.suppressMini
  ) {
    return
  }
  snapshot = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return snapshot
}

/** Publica la altura real de una card mini. Se borra con `0`. */
export function setFloatingCardHeight(source: string, height: number) {
  const value = Math.max(0, Math.round(height))
  if (value === 0) {
    if (!heights.delete(source)) return
  } else {
    if (heights.get(source) === value) return
    heights.set(source, value)
  }
  publish()
}

/** Publica el estado del chat flotante. */
export function setFloatingChat(open: boolean, suppress: boolean) {
  if (chatOpen === open && suppressMini === suppress) return
  chatOpen = open
  suppressMini = suppress
  publish()
}

/** Estado compartido de las cards flotantes. */
export function useFloatingLayout(): FloatingSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * Observa el alto real de una card mini y lo publica. Así el chat se apila
 * sobre lo que la card mide de verdad, no sobre una estimación.
 */
export function useFloatingCardHeight(
  source: string,
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    const element = ref.current
    if (!enabled || !element) {
      setFloatingCardHeight(source, 0)
      return
    }
    const report = () => setFloatingCardHeight(source, element.getBoundingClientRect().height)
    report()
    const observer = new ResizeObserver(report)
    observer.observe(element)
    return () => {
      observer.disconnect()
      setFloatingCardHeight(source, 0)
    }
  }, [source, ref, enabled])
}

/** Tamaño de la ventana que se actualiza con zoom, redimensionado y giro. */
export function useViewport() {
  const [size, setSize] = useState(() =>
    typeof window === 'undefined'
      ? { width: 1280, height: 800 }
      : { width: window.innerWidth, height: window.innerHeight },
  )

  useEffect(() => {
    const update = () => {
      const width = window.innerWidth
      const height = window.innerHeight
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      )
    }

    // `resize` cubre el redimensionado y el zoom del navegador; `visualViewport`
    // añade los cambios de la barra del navegador en móvil.
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    const viewport = window.visualViewport
    viewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      viewport?.removeEventListener('resize', update)
    }
  }, [])

  return size
}

/** Insets del sistema (muesca y barra de gestos). */
let safeAreaBottom: number | null = null

function readSafeAreaBottom(): number {
  if (safeAreaBottom !== null) return safeAreaBottom
  if (typeof document === 'undefined') return 0
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;left:-9999px;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  safeAreaBottom = Math.round(probe.getBoundingClientRect().height)
  probe.remove()
  return safeAreaBottom
}

export interface FloatingChatLayout {
  right: number
  bottom: number
  width: number
  height: number
  /** No cabe la card mini: se oculta (y su audio sigue) mientras el chat esté abierto. */
  suppressMini: boolean
}

interface LayoutInput {
  viewportWidth: number
  viewportHeight: number
  /** Alto medido de la card mini visible, o 0. */
  miniHeight: number
  /** Alto máximo según el estado (reducido o ampliado). */
  maxHeight: number
}

/**
 * Coloca el chat flotante respecto a la card mini:
 *
 * 1. Pantallas estrechas: hoja de ancho completo y la card mini se oculta.
 * 2. Si caben uno al lado del otro, el chat va a la izquierda de la card mini
 *    y los dos conservan su tamaño completo.
 * 3. Si no caben en horizontal pero sí apilados, el chat se pone encima.
 * 4. Si no cabe de ninguna forma, el chat toma todo el alto y la card se oculta.
 */
export function layoutFloatingChat({
  viewportWidth,
  viewportHeight,
  miniHeight,
  maxHeight,
}: LayoutInput): FloatingChatLayout {
  const gap = FLOATING_GAP
  const bottomGap = gap + readSafeAreaBottom()
  const fullWidth = Math.max(240, viewportWidth - gap * 2)
  const height = Math.min(maxHeight, Math.max(240, viewportHeight - bottomGap - gap))

  if (viewportWidth < NARROW_VIEWPORT) {
    return {
      right: gap,
      bottom: bottomGap,
      width: fullWidth,
      height,
      suppressMini: miniHeight > 0,
    }
  }

  const miniWidth = Math.min(MINI_CARD_WIDTH, fullWidth)
  const chatWidth = Math.min(CHAT_WIDTH, fullWidth)
  const sideBySide = gap + miniWidth + gap + chatWidth + gap

  if (miniHeight > 0 && viewportWidth >= sideBySide) {
    return {
      right: gap + miniWidth + gap,
      bottom: bottomGap,
      width: chatWidth,
      height,
      suppressMini: false,
    }
  }

  const stacked = viewportHeight - bottomGap - miniHeight - gap - gap
  if (miniHeight > 0 && stacked >= CHAT_MIN_HEIGHT) {
    return {
      right: gap,
      bottom: bottomGap + miniHeight + gap,
      width: chatWidth,
      height: Math.min(maxHeight, stacked),
      suppressMini: false,
    }
  }

  return {
    right: gap,
    bottom: bottomGap,
    width: chatWidth,
    height,
    suppressMini: miniHeight > 0,
  }
}
