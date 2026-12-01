import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { club } from '../club'
import { Alert, Spinner } from './ui'

interface SupportBlock {
  title?: string
  body?: string
}

interface SupportQr {
  label?: string
  description?: string
  /** URL o texto que se codifica en el QR generado. */
  value?: string
  /** Imagen propia del QR; se usa solo si no hay `value`. */
  image?: string
}

interface SupportLink {
  label?: string
  url?: string
  description?: string
}

interface SupportFile {
  title?: string
  intro?: string
  updated_at?: string
  blocks?: SupportBlock[]
  qrs?: SupportQr[]
  links?: SupportLink[]
}

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: SupportFile }
  | { status: 'error'; message: string }

// El JSON es estático: se pide una sola vez y se comparte entre aperturas.
let supportPromise: Promise<SupportFile> | null = null
let supportDataCache: SupportFile | null = null

function getCachedSupport(): SupportFile | null {
  return supportDataCache
}

function loadSupport(): Promise<SupportFile> {
  if (!supportPromise) {
    supportPromise = fetch(`${import.meta.env.BASE_URL}data/support.json`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`No pudimos cargar el apoyo (${response.status}).`)
        }
        const data = (await response.json()) as SupportFile
        supportDataCache = data
        return data
      })
      .catch((cause: unknown) => {
        // Permite reintentar si fue un error de red o el JSON no existía.
        supportPromise = null
        throw cause
      })
  }
  return supportPromise
}

/**
 * Modal de apoyo al proyecto. Reutiliza el patrón estático de la discografía:
 * el contenido vive en `public/data/support.json` y no toca el backend.
 */
export function SupportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<State>(() => {
    const cached = getCachedSupport()
    return cached ? { status: 'ready', data: cached } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Carga perezosa: el JSON solo se pide cuando el modal se abre.
  useEffect(() => {
    if (!open) return
    let active = true
    const cachedData = getCachedSupport()
    setState((prev) =>
      prev.status === 'ready' ? prev : cachedData ? { status: 'ready', data: cachedData } : { status: 'loading' },
    )

    loadSupport()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          message: cause instanceof Error ? cause.message : 'No pudimos cargar el apoyo.',
        })
      })

    return () => {
      active = false
    }
  }, [open, attempt])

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

  const data = state.status === 'ready' ? state.data : null
  const blocks = (data?.blocks ?? []).filter(
    (block): block is SupportBlock & { body: string } => Boolean(block?.body),
  )
  const qrs = (data?.qrs ?? []).filter((qr) => Boolean(qr?.value || qr?.image))
  const links = (data?.links ?? []).filter(
    (link): link is SupportLink & { url: string } => Boolean(link?.url),
  )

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
        aria-labelledby="support-title"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-line bg-panel shadow-2xl sm:max-h-[85vh] sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-panel/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Comunidad</p>
            <h2
              id="support-title"
              className="mt-1 font-display text-2xl uppercase leading-none sm:text-3xl"
            >
              {data?.title ?? 'Apoyo al proyecto'}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar apoyo"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-line text-mute transition-colors hover:border-brand hover:text-brand"
          >
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
          {state.status === 'loading' && (
            <div className="grid place-items-center py-16">
              <Spinner label="Cargando apoyo…" />
            </div>
          )}

          {state.status === 'error' && (
            <div className="space-y-4">
              <Alert tone="error">{state.message}</Alert>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
              >
                Reintentar
              </button>
            </div>
          )}

          {state.status === 'ready' && data && (
            <>
              {data.intro && (
                <p className="max-w-2xl text-sm leading-relaxed text-mute sm:text-base">
                  {data.intro}
                </p>
              )}

              {blocks.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {blocks.map((block, index) => (
                    <div
                      key={`${block.title ?? 'bloque'}-${index}`}
                      className="rounded-xl border border-line bg-ink/40 p-4"
                    >
                      {block.title && <p className="font-bold text-paper">{block.title}</p>}
                      <p className="mt-1 text-sm leading-relaxed text-mute">{block.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {qrs.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">QR</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {qrs.map((qr, index) => (
                      <div
                        key={`${qr.label ?? 'qr'}-${index}`}
                        className="rounded-xl border border-line bg-ink/40 p-4 text-center"
                      >
                        <div className="mx-auto w-full max-w-[10rem] rounded-xl bg-paper p-3">
                          {qr.value ? (
                            <QRCodeSVG
                              value={qr.value}
                              size={192}
                              bgColor={club.theme.paper}
                              fgColor={club.theme.ink}
                              level="M"
                              title={`QR de ${qr.label ?? 'apoyo'}`}
                              className="block h-auto w-full"
                            />
                          ) : qr.image ? (
                            <img
                              src={qr.image}
                              alt={`QR de ${qr.label ?? 'apoyo'}`}
                              loading="lazy"
                              className="block h-auto w-full"
                            />
                          ) : null}
                        </div>
                        {qr.label && <p className="mt-3 font-bold text-paper">{qr.label}</p>}
                        {qr.description && (
                          <p className="mt-1 text-sm text-mute">{qr.description}</p>
                        )}
                        {qr.value && /^https?:\/\//i.test(qr.value) && (
                          <a
                            href={qr.value}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 inline-block text-sm font-bold text-brand hover:text-paper"
                          >
                            Abrir enlace
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {links.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Links</p>
                  <div className="mt-3 space-y-2">
                    {links.map((link, index) => {
                      const external = !link.url.startsWith('mailto:')
                      return (
                        <a
                          key={`${link.label ?? link.url}-${index}`}
                          href={link.url}
                          target={external ? '_blank' : undefined}
                          rel={external ? 'noopener noreferrer' : undefined}
                          className="block rounded-xl border border-line bg-ink/40 p-4 transition-colors hover:border-brand"
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="font-bold text-paper">{link.label ?? link.url}</span>
                            <span aria-hidden="true" className="text-brand">
                              ↗
                            </span>
                          </span>
                          {link.description && (
                            <span className="mt-1 block text-sm text-mute">{link.description}</span>
                          )}
                        </a>
                      )
                    })}
                  </div>
                </div>
              )}

              {data.updated_at && (
                <p className="border-t border-line pt-4 text-xs uppercase tracking-[0.16em] text-mute">
                  Actualizado: {data.updated_at}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
