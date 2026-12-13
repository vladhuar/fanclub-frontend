import { useSyncExternalStore } from 'react'

/** Reproductor flotante que tiene el foco. Solo se muestra uno a la vez. */
export type FocusedPlayer = 'music' | 'live'

let focused: FocusedPlayer | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Pasa el foco a un reproductor. La card mini del otro se oculta (y su audio
 * se pausa) para que no queden dos reproductores apilados.
 */
export function focusPlayer(kind: FocusedPlayer) {
  if (focused === kind) return
  focused = kind
  emit()
}

/** Suelta el foco si lo tenía ese reproductor. */
export function blurPlayer(kind: FocusedPlayer) {
  if (focused !== kind) return
  focused = null
  emit()
}

function getFocusedPlayer(): FocusedPlayer | null {
  return focused
}

/** Store mínimo fuera de React: lo comparten la música y el directo. */
export function useFocusedPlayer(): FocusedPlayer | null {
  return useSyncExternalStore(subscribe, getFocusedPlayer, () => null)
}
