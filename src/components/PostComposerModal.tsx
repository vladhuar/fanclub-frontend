import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { PostComposer } from './PostComposer'

/**
 * Modal de publicación del feed. Reutiliza el formulario completo (con vista
 * previa) en lugar de una página aparte, para no ocupar un lugar en el menú.
 */
export function PostComposerModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Escape, bloqueo del scroll y foco inicial.
  useEffect(() => {
    if (!open) return

    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const dialog = dialogRef.current
      if (!dialog) return
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previous?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-composer-title"
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-t-2xl border border-line bg-ink shadow-2xl outline-none sm:max-h-[88vh] sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-ink/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
              Nueva historia
            </p>
            <h2
              id="post-composer-title"
              className="mt-1 font-display text-2xl uppercase leading-none sm:text-3xl"
            >
              Crear publicación
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar publicación"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-line text-mute transition-colors hover:border-brand hover:text-brand"
          >
            <svg
              viewBox="0 0 20 20"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        <div className="px-5 py-5 sm:px-6 sm:py-6">
          <PostComposer
            onCreated={() => {
              onClose()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}
