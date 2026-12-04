/** Cantidad de caracteres visibles: los emojis cuentan como uno. */
export function textLength(value: string): number {
  return Array.from(value).length
}

/** Recorta el texto al máximo de caracteres visibles. */
export function clampText(value: string, max: number): string {
  const chars = Array.from(value)
  if (chars.length <= max) return value
  return chars.slice(0, max).join('')
}

/**
 * Inserta texto en la posición actual del cursor y devuelve el valor
 * resultante junto con la nueva posición del cursor.
 */
export function insertAtSelection(
  element: HTMLTextAreaElement | null,
  value: string,
  insert: string,
  max: number,
): { value: string; cursor: number } {
  const start = element?.selectionStart ?? value.length
  const end = element?.selectionEnd ?? value.length
  const next = clampText(value.slice(0, start) + insert + value.slice(end), max)
  return { value: next, cursor: Math.min(start + insert.length, next.length) }
}
