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
/**
 * Ancho de la card mini (24rem). El video queda en 216 px, cómodo dentro del
 * mínimo de 200x200 de YouTube: con menos se activa su barra compacta.
 */
export const MINI_CARD_WIDTH = 384
/** Ancho del chat flotante en escritorio: el mismo de la card mini (24rem). */
export const CHAT_WIDTH = 384
/** Debajo de este ancho el chat es una hoja de ancho completo. */
export const NARROW_VIEWPORT = 768
/** Alto mínimo para apilar el chat sobre la card mini en móvil. */
export const CHAT_NARROW_MIN = 240
/** Cabecera fija de la página: el chat apilado en móvil no se mete debajo. */
const SITE_HEADER_ID = 'site-header'
/**
 * Ancho mínimo para poner la card a la izquierda del chat: card, separación,
 * chat y los dos márgenes de la ventana.
 */
export const SIDE_BY_SIDE_MIN_WIDTH = MINI_CARD_WIDTH + CHAT_WIDTH + FLOATING_GAP * 3
/**
 * Alto mínimo del panel del chat para que YouTube pinte el campo de escritura
 * y la línea legal completa. Medido con iframes del chat real: a 360 px de
 * iframe ya se ve todo; por debajo de ~300 se corta la línea legal. 405 de
 * panel deja el iframe en ~358 px, así que cuando se apila nunca se recorta.
 */
export const CHAT_STACK_MIN = 405
/** Alto cómodo con el chat reducido. */
export const CHAT_COMFORT_HEIGHT = 440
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
  /**
   * Cuánto se desplaza la card mini desde la derecha cuando el chat va a su
   * lado (0 = comparten columna, el chat encima).
   */
  miniOffset: number
}

const EMPTY: FloatingSnapshot = {
  miniHeight: 0,
  miniVisible: false,
  chatOpen: false,
  suppressMini: false,
  miniOffset: 0,
}

let snapshot: FloatingSnapshot = EMPTY
const heights = new Map<string, number>()
let chatOpen = false
let suppressMini = false
let miniOffset = 0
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
    miniOffset,
  }
  if (
    next.miniHeight === snapshot.miniHeight &&
    next.miniVisible === snapshot.miniVisible &&
    next.chatOpen === snapshot.chatOpen &&
    next.suppressMini === snapshot.suppressMini &&
    next.miniOffset === snapshot.miniOffset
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

/** Publica el estado del chat flotante y si la card se mueve a su izquierda. */
export function setFloatingChat(open: boolean, suppress: boolean, offset = 0) {
  const nextOffset = Math.max(0, Math.round(offset))
  if (chatOpen === open && suppressMini === suppress && miniOffset === nextOffset) return
  chatOpen = open
  suppressMini = suppress
  miniOffset = nextOffset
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

/**
 * Tamaño del viewport de *layout*: `clientWidth`/`clientHeight` descuentan la
 * barra de scroll, que es justo el área donde se ancla `position: fixed`.
 * `innerWidth` la incluye y hacía que las cards sobresalieran por el borde.
 */
function measureViewport() {
  if (typeof document === 'undefined') return { width: 1280, height: 800 }
  const root = document.documentElement
  return {
    width: root.clientWidth || window.innerWidth,
    height: root.clientHeight || window.innerHeight,
  }
}

/** Tamaño de la ventana que se actualiza con zoom, redimensionado y giro. */
export function useViewport() {
  const [size, setSize] = useState(measureViewport)

  useEffect(() => {
    const update = () => {
      const next = measureViewport()
      setSize((previous) =>
        previous.width === next.width && previous.height === next.height ? previous : next,
      )
    }

    // `resize` cubre el redimensionado y el zoom; `visualViewport` añade los
    // cambios de la barra del navegador en móvil. El observer del documento
    // atrapa lo que no dispara `resize`: la aparición de la barra de scroll,
    // que cambia `clientWidth`, y los cambios de zoom del navegador.
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    const viewport = window.visualViewport
    viewport?.addEventListener('resize', update)
    const observer = new ResizeObserver(update)
    observer.observe(document.documentElement)
    update()
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      viewport?.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [])

  return size
}

/** Borde inferior de la cabecera fija (0 si todavía no está montada). */
function readTopInset(): number {
  if (typeof document === 'undefined') return 0
  const header = document.getElementById(SITE_HEADER_ID)
  return header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0
}

/**
 * Mide la cabecera fija para que el chat de móvil empiece por debajo de ella
 * y no quede tapado por la barra de navegación.
 */
export function useFloatingTopInset(): number {
  const [inset, setInset] = useState(readTopInset)

  useEffect(() => {
    const header = document.getElementById(SITE_HEADER_ID)
    if (!header) return
    const report = () => setInset(readTopInset())
    report()
    const observer = new ResizeObserver(report)
    observer.observe(header)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
    }
  }, [])

  return inset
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
  /** La card mini va a la izquierda del chat: ventanas bajas y anchas. */
  sideBySide: boolean
  /** Desplazamiento extra desde la derecha para colocar la card mini (0 = columna). */
  miniOffset: number
}

interface LayoutInput {
  viewportWidth: number
  viewportHeight: number
  /** Alto medido de la card mini visible, o 0. */
  miniHeight: number
  /** Alto máximo según el estado (reducido o ampliado). */
  maxHeight: number
  /** Borde inferior de la cabecera fija; en móvil el chat no se mete debajo. */
  topInset?: number
}

/**
 * Coloca el chat flotante respecto a la card mini:
 *
 * 1. Pantallas estrechas: el chat va a ancho completo **encima** de la card
 *    mini, así el video sigue visible abajo. Si no hay hueco para los dos, el
 *    chat toma el alto y la card se oculta mientras esté abierto.
 * 2. El chat se apila **encima** de la card mini, en la misma columna de la
 *    derecha, con la card plegada (solo su barra de controles).
 * 3. Si la ventana no da el alto necesario pero sí el ancho (1024x768 al 100 %
 *    deja ~600 px útiles), la card se pone **a la izquierda** del chat: los dos
 *    a tamaño completo y el chat sin recortar.
 * 4. Si tampoco cabe así, el chat toma todo el alto y la card se oculta
 *    mientras el chat esté abierto; el audio sigue sonando.
 *
 * El chat nunca se sale de la ventana: `bottom` y `height` salen del mismo
 * `room`, así que `top` siempre es ≥ 12 px.
 */
export function layoutFloatingChat({
  viewportWidth,
  viewportHeight,
  miniHeight,
  maxHeight,
  topInset = 0,
}: LayoutInput): FloatingChatLayout {
  const gap = FLOATING_GAP
  const bottomGap = gap + readSafeAreaBottom()
  const fullWidth = Math.max(240, viewportWidth - gap * 2)
  const room = Math.max(240, viewportHeight - bottomGap - gap)

  if (viewportWidth < NARROW_VIEWPORT) {
    // En móvil el chat nunca tapa el reproductor: se apila encima de la card
    // mini y el video queda visible debajo. Se descuenta la cabecera fija para
    // que el panel y sus botones no terminen detrás de ella.
    const topGap = gap + Math.max(0, topInset)
    const narrowRoom = Math.max(240, viewportHeight - bottomGap - topGap)
    const stacked = viewportHeight - bottomGap - miniHeight - topGap - gap

    if (miniHeight > 0 && stacked >= CHAT_NARROW_MIN) {
      return {
        right: gap,
        bottom: bottomGap + miniHeight + gap,
        width: fullWidth,
        height: Math.min(maxHeight, stacked),
        suppressMini: false,
        sideBySide: false,
        miniOffset: 0,
      }
    }

    return {
      right: gap,
      bottom: bottomGap,
      width: fullWidth,
      height: Math.min(maxHeight, narrowRoom),
      suppressMini: miniHeight > 0,
      sideBySide: false,
      miniOffset: 0,
    }
  }

  const width = Math.min(CHAT_WIDTH, fullWidth)
  const stacked = viewportHeight - bottomGap - miniHeight - gap - gap

  // 1. Cabe apilado: lo acordado para ventanas con alto.
  if (miniHeight > 0 && stacked >= CHAT_STACK_MIN) {
    return {
      right: gap,
      bottom: bottomGap + miniHeight + gap,
      width,
      height: Math.min(maxHeight, stacked),
      suppressMini: false,
      sideBySide: false,
      miniOffset: 0,
    }
  }

  // 2. Falta alto pero sobra ancho: la card a la izquierda del chat.
  if (miniHeight > 0 && viewportWidth >= SIDE_BY_SIDE_MIN_WIDTH && room >= CHAT_STACK_MIN) {
    return {
      right: gap,
      bottom: bottomGap,
      width,
      height: Math.min(CHAT_MAX_HEIGHT, room),
      suppressMini: false,
      sideBySide: true,
      miniOffset: width + gap,
    }
  }

  // 3. Sin hueco: el chat toma el alto y la card se oculta mientras esté abierto.
  return {
    right: gap,
    bottom: bottomGap,
    width,
    height: Math.min(maxHeight, room),
    suppressMini: miniHeight > 0,
    sideBySide: false,
    miniOffset: 0,
  }
}
