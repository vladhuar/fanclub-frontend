import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Alert, Spinner } from './ui'

interface WelcomeBlock {
  title?: string
  body?: string
}

interface WelcomeLink {
  label?: string
  url?: string
  description?: string
}

export interface WelcomeFile {
  /** Si es `false`, el aviso no se abre solo al entrar (el link del pie sigue funcionando). */
  enabled?: boolean
  badge?: string
  title?: string
  intro?: string
  blocks?: WelcomeBlock[]
  links?: WelcomeLink[]
  updated_at?: string
  acceptLabel?: string
}

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: WelcomeFile }
  | { status: 'error'; message: string }

// El JSON es estático: se pide una sola vez y se comparte entre aperturas.
let welcomePromise: Promise<WelcomeFile> | null = null
let welcomeDataCache: WelcomeFile | null = null

/** Devuelve el aviso ya cargado, para abrir el modal sin salto de altura. */
export function getCachedWelcome(): WelcomeFile | null {
  return welcomeDataCache
}

/** Carga el aviso de bienvenida desde `public/data/welcome.json`. */
export function loadWelcome(): Promise<WelcomeFile> {
  if (!welcomePromise) {
    welcomePromise = fetch(`${import.meta.env.BASE_URL}data/welcome.json`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`No pudimos cargar la información (${response.status}).`)
        }
        const data = (await response.json()) as WelcomeFile
        welcomeDataCache = data
        return data
      })
      .catch((cause: unknown) => {
        // Permite reintentar si fue un error de red o el JSON no existía.
        welcomePromise = null
        throw cause
      })
  }
  return welcomePromise
}

/** Copia texto al portapapeles; usa un fallback si la Clipboard API no está disponible. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Sin permiso o fuera de un contexto seguro: se prueba el fallback.
  }

  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  } catch {
    return false
  }
}

/**
 * Aviso de bienvenida con disclaimer, alcance, fuentes y términos de uso.
 * El contenido vive en `public/data/welcome.json` y no toca el backend.
 */
export function WelcomeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<State>(() => {
    const cached = getCachedWelcome()
    return cached ? { status: 'ready', data: cached } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const acceptRef = useRef<HTMLButtonElement>(null)

  // Carga perezosa: el JSON solo se pide cuando el modal se abre.
  useEffect(() => {
    if (!open) return
    let active = true
    const cachedData = getCachedWelcome()
    setState((previous) =>
      previous.status === 'ready'
        ? previous
        : cachedData
          ? { status: 'ready', data: cachedData }
          : { status: 'loading' },
    )

    loadWelcome()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          message:
            cause instanceof Error ? cause.message : 'No pudimos cargar la información.',
        })
      })

    return () => {
      active = false
    }
  }, [open, attempt])

  // Escape, bloqueo del scroll, foco inicial y trampa de foco.
  useEffect(() => {
    if (!open) return

    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    acceptRef.current?.focus()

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

  const handleCopyEmail = async (email: string) => {
    const copied = await copyToClipboard(email)
    if (!copied) return
    setCopiedEmail(email)
    window.setTimeout(() => {
      setCopiedEmail((current) => (current === email ? null : current))
    }, 2000)
  }

  if (!open) return null

  const data = state.status === 'ready' ? state.data : null
  const blocks = (data?.blocks ?? []).filter(
    (block): block is WelcomeBlock & { body: string } => Boolean(block?.body),
  )
  const links = (data?.links ?? []).filter(
    (link): link is WelcomeLink & { url: string } => Boolean(link?.url),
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
        aria-labelledby="welcome-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-panel shadow-2xl sm:max-h-[85vh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-panel/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
              {data?.badge ?? 'Antes de entrar'}
            </p>
            <h2
              id="welcome-title"
              className="mt-1 font-display text-2xl uppercase leading-none sm:text-3xl"
            >
              {data?.title ?? 'Bienvenido'}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar información"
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

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
          {state.status === 'loading' && (
            <div className="grid place-items-center py-16">
              <Spinner label="Cargando información…" />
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
                <p className="max-w-xl text-sm leading-relaxed text-mute sm:text-base">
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

              {links.length > 0 && (
                <div className="space-y-2">
                  {links.map((link, index) => {
                    const isMailto = link.url.startsWith('mailto:')
                    let email: string | null = null
                    if (isMailto) {
                      const raw = link.url.slice('mailto:'.length).split('?')[0]
                      try {
                        email = decodeURIComponent(raw)
                      } catch {
                        email = raw
                      }
                    }

                    // El correo se abre con mailto y, si el sistema no tiene una
                    // app asociada, el botón de copiar ofrece un respaldo.
                    if (email) {
                      const mailtoHref = link.url.includes('?')
                        ? link.url
                        : `${link.url}?subject=${encodeURIComponent('Consulta desde JMV Fans')}`
                      return (
                        <div
                          key={`${link.label ?? link.url}-${index}`}
                          className="rounded-xl border border-line bg-ink/40 p-4"
                        >
                          <p className="font-bold text-paper">{link.label ?? 'Contacto'}</p>
                          <a
                            href={mailtoHref}
                            className="mt-1 inline-block break-all text-sm font-medium text-brand hover:underline"
                          >
                            {email}
                          </a>
                          {link.description && (
                            <p className="mt-1 text-sm leading-relaxed text-mute">
                              {link.description}
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <a
                              href={mailtoHref}
                              className="rounded-md bg-brand px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-white"
                            >
                              Escribir correo
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyEmail(email)}
                              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
                            >
                              {copiedEmail === email ? 'Correo copiado' : 'Copiar correo'}
                            </button>
                          </div>
                        </div>
                      )
                    }

                    const external = !isMailto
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
              )}

              {data.updated_at && (
                <p className="border-t border-line pt-4 text-xs uppercase tracking-[0.16em] text-mute">
                  Actualizado: {data.updated_at}
                </p>
              )}
            </>
          )}
        </div>

        <div className="border-t border-line bg-panel/95 px-5 py-4 backdrop-blur sm:px-6">
          <button
            ref={acceptRef}
            type="button"
            onClick={onClose}
            className="w-full rounded-md bg-brand px-5 py-3 font-bold text-ink transition-colors hover:bg-white sm:w-auto"
          >
            {data?.acceptLabel ?? 'Entendido'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
