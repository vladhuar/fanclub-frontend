import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'

export interface ActionMenuItem {
  id: string
  label: string
  detail?: string
  disabled?: boolean
  onSelect: () => void
}

interface ActionMenuProps {
  label: string
  items: ActionMenuItem[]
  /** Texto del botón mientras la acción se está ejecutando. */
  busyLabel?: string
  busy?: boolean
  disabled?: boolean
  variant?: 'primary' | 'secondary'
  /** `sm` usa el tamaño compacto de las tarjetas. */
  size?: 'md' | 'sm'
  /** Clases extra para el botón (ancho, color, alineación). */
  triggerClassName?: string
}

const triggerVariants: Record<'primary' | 'secondary', string> = {
  primary: 'bg-brand text-ink hover:bg-white',
  secondary: 'border border-line hover:border-brand hover:text-brand',
}

const triggerSizes: Record<'md' | 'sm', string> = {
  md: 'px-4 py-2 text-sm',
  sm: 'px-3 py-2 text-xs',
}

/**
 * Botón con menú desplegable para agrupar acciones relacionadas.
 * Cierra con Escape o click afuera y devuelve el foco al botón.
 */
export function ActionMenu({
  label,
  items,
  busy = false,
  busyLabel = 'Generando…',
  disabled = false,
  variant = 'secondary',
  size = 'md',
  triggerClassName = '',
}: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const menuId = useId()
  const isDisabled = disabled || busy

  // Al abrir, el foco va al primer ítem disponible.
  useEffect(() => {
    if (!open) return
    const first = itemRefs.current.find((item) => item && !item.disabled)
    first?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  // Si la acción arranca (busy) o se deshabilita, el menú ya no es útil.
  useEffect(() => {
    if (isDisabled) setOpen(false)
  }, [isDisabled])

  const enabledItems = () =>
    itemRefs.current.filter(
      (item): item is HTMLButtonElement => Boolean(item && !item.disabled),
    )

  const focusSibling = (current: HTMLButtonElement, direction: 1 | -1) => {
    const enabled = enabledItems()
    if (enabled.length === 0) return
    const index = enabled.indexOf(current)
    enabled[(index + direction + enabled.length) % enabled.length]?.focus()
  }

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target
    if (!(target instanceof HTMLButtonElement)) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusSibling(target, 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusSibling(target, -1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      enabledItems()[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      const enabled = enabledItems()
      enabled[enabled.length - 1]?.focus()
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={isDisabled}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex items-center gap-2 rounded-md font-bold transition-colors disabled:opacity-60 ${triggerSizes[size]} ${triggerVariants[variant]} ${triggerClassName}`}
      >
        {busy ? busyLabel : label}
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M2 4.5l4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          className="absolute left-0 z-30 mt-2 w-64 overflow-hidden rounded-lg border border-line bg-panel p-1 shadow-2xl"
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={(element) => {
                itemRefs.current[index] = element
              }}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
              className="block w-full rounded-md px-3 py-2 text-left transition-colors hover:bg-ink focus:bg-ink focus:outline-none disabled:opacity-50"
            >
              <span className="block text-sm font-bold">{item.label}</span>
              {item.detail && (
                <span className="mt-0.5 block text-xs leading-snug text-mute">{item.detail}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
