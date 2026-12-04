import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EMOJI_GROUPS } from '../lib/emojis'

interface PanelPosition {
  left: number
  width: number
  maxHeight: number
  top?: number
  bottom?: number
}

/**
 * Selector de emojis liviano, sin dependencias. Inserta el emoji elegido en la
 * posición del cursor del campo que lo usa y permanece abierto para poder
 * agregar varios seguidos.
 *
 * El panel se dibuja en un portal con posición fija para que no lo recorten
 * los contenedores con `overflow` de los modales.
 */
export function EmojiPicker({
  onPick,
  label = 'Insertar emoji',
}: {
  onPick: (emoji: string) => void
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [groupIndex, setGroupIndex] = useState(0)
  const [position, setPosition] = useState<PanelPosition | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const updatePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return

    const margin = 8
    const width = Math.min(288, window.innerWidth - margin * 2)
    const left = Math.min(
      Math.max(margin, rect.left),
      Math.max(margin, window.innerWidth - width - margin),
    )
    const spaceAbove = rect.top - margin * 2
    const spaceBelow = window.innerHeight - rect.bottom - margin * 2
    const openAbove = spaceAbove >= 260 || spaceAbove >= spaceBelow
    const maxHeight = Math.max(180, Math.min(320, openAbove ? spaceAbove : spaceBelow))

    setPosition(
      openAbove
        ? { left, width, maxHeight, bottom: window.innerHeight - rect.top + margin }
        : { left, width, maxHeight, top: rect.bottom + margin },
    )
  }, [])

  const openPanel = () => {
    updatePosition()
    setOpen(true)
  }

  // Cierra al hacer clic fuera o con Escape. El panel vive en un portal, así
  // que hay que comprobar ambos nodos.
  useEffect(() => {
    if (!open) return

    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Node
      if (wrapperRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Evita que un modal abierto también se cierre con este Escape.
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    const handleReposition = () => updatePosition()

    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    window.addEventListener('resize', handleReposition)
    window.addEventListener('scroll', handleReposition, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('resize', handleReposition)
      window.removeEventListener('scroll', handleReposition, true)
    }
  }, [open, updatePosition])

  const group = EMOJI_GROUPS[groupIndex] ?? EMOJI_GROUPS[0]

  return (
    <div ref={wrapperRef} className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        className="grid h-9 w-9 place-items-center rounded-md border border-line text-lg leading-none transition-colors hover:border-brand hover:text-brand"
      >
        <span aria-hidden="true">🙂</span>
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Selector de emojis"
            style={{
              position: 'fixed',
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
              ...(position.top !== undefined ? { top: position.top } : {}),
              ...(position.bottom !== undefined ? { bottom: position.bottom } : {}),
            }}
            className="z-[200] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel p-3 shadow-2xl"
          >
            <div className="flex flex-wrap gap-1 border-b border-line pb-2">
              {EMOJI_GROUPS.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setGroupIndex(index)}
                  aria-pressed={index === groupIndex}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                    index === groupIndex
                      ? 'bg-brand text-ink'
                      : 'text-mute hover:bg-ink hover:text-paper'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-8 gap-0.5">
              {group.emojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onPick(emoji)}
                  className="grid h-8 w-8 place-items-center rounded text-xl leading-none transition-colors hover:bg-ink"
                >
                  <span aria-hidden="true">{emoji}</span>
                  <span className="sr-only">{emoji}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
