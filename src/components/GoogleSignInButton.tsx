import { useEffect, useRef } from 'react'
import { GOOGLE_CLIENT_ID } from '../config'

const SCRIPT_ID = 'google-gsi-client'
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

// Google acepta anchos entre 200 y 400 px para el botón estándar.
const MIN_BUTTON_WIDTH = 200
const MAX_BUTTON_WIDTH = 400
// Alto real del botón con size: 'large' (el iframe de Google mide 44 px).
const BUTTON_HEIGHT = 40

// Una sola promesa por página: el script de Google no debe cargarse dos veces.
let scriptPromise: Promise<void> | null = null

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.google?.accounts?.id) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google.')))
      return
    }

    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.src = SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('No se pudo cargar Google.'))
    document.head.appendChild(script)
  })

  return scriptPromise
}

/** Ancho del botón igual al del contenedor, acotado al rango que acepta Google. */
function measureButtonWidth(element: HTMLElement): number {
  const available = Math.floor(element.getBoundingClientRect().width)
  return Math.min(MAX_BUTTON_WIDTH, Math.max(MIN_BUTTON_WIDTH, available))
}

/**
 * Google dibuja el botón dentro de un iframe con 10 px de margen a los lados y
 * 2 px arriba/abajo reservados para su anillo de foco. Ese margen se ve como un
 * marco blanco sobre fondos oscuros, así que recortamos el iframe al área exacta
 * del botón. El iframe vive en nuestro DOM, su contenido no.
 */
function clipGoogleButton(container: HTMLElement, requestedWidth: number) {
  const iframe = container.querySelector('iframe')
  if (!iframe) return

  // Google asigna el tamaño del iframe después de `renderButton()`, por lo que
  // al primer intento `style.width/height` pueden estar vacíos. Se usa el
  // tamaño medido como respaldo y se omite el recorte si todavía no hay layout.
  const rect = iframe.getBoundingClientRect()
  const iframeWidth = Number.parseFloat(iframe.style.width) || rect.width
  const iframeHeight = Number.parseFloat(iframe.style.height) || rect.height
  if (!iframeWidth || !iframeHeight) return

  const extraX = Math.max(0, Math.round((iframeWidth - requestedWidth) / 2))
  const extraY = Math.max(0, Math.round((iframeHeight - BUTTON_HEIGHT) / 2))
  const clipPath = `inset(${extraY}px ${extraX}px round 4px)`

  // Evita mutaciones en bucle desde el MutationObserver.
  if (iframe.style.clipPath !== clipPath) {
    iframe.style.clipPath = clipPath
  }
}

interface GoogleSignInButtonProps {
  /** Recibe el ID token (JWT) que hay que enviar al backend. */
  onCredential: (credential: string) => void
  disabled?: boolean
  text?: 'continue_with' | 'signin_with' | 'signup_with'
}

/**
 * Botón oficial de Google Identity Services.
 * Se ajusta al ancho disponible (máximo 400 px) para alinearse con los campos
 * del formulario. Si no hay VITE_GOOGLE_CLIENT_ID no renderiza nada.
 */
export function GoogleSignInButton({
  onCredential,
  disabled = false,
  text = 'continue_with',
}: GoogleSignInButtonProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const callbackRef = useRef(onCredential)
  callbackRef.current = onCredential

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let active = true
    let observer: ResizeObserver | null = null
    let clipObserver: MutationObserver | null = null
    let renderedWidth = 0

    const render = () => {
      const wrapper = wrapperRef.current
      const container = containerRef.current
      if (!active || !wrapper || !container || !window.google?.accounts?.id) return

      const width = measureButtonWidth(wrapper)
      // Evita re-renderizar por cambios de 1-2 px (barra de scroll, redondeos).
      if (Math.abs(width - renderedWidth) < 8) return
      renderedWidth = width

      container.innerHTML = ''
      window.google.accounts.id.renderButton(container, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text,
        shape: 'rectangular',
        logo_alignment: 'left',
        locale: 'es',
        width,
      })
      clipGoogleButton(container, width)
    }

    loadGoogleScript()
      .then(() => {
        if (!active || !window.google?.accounts?.id) return

        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response.credential) callbackRef.current(response.credential)
          },
          ux_mode: 'popup',
        })

        // Google inserta y redimensiona el iframe después de `renderButton()`;
        // se reaplica el recorte en cuanto cambie el DOM o su estilo.
        const container = containerRef.current
        if (container && typeof MutationObserver !== 'undefined') {
          clipObserver = new MutationObserver(() => {
            clipGoogleButton(container, renderedWidth)
          })
          clipObserver.observe(container, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style'],
          })
        }

        render()

        // Repaso por si Google terminó de dimensionar sin una mutación nueva.
        window.requestAnimationFrame(() => {
          if (!active) return
          const current = containerRef.current
          if (current) clipGoogleButton(current, renderedWidth)
        })

        const wrapper = wrapperRef.current
        if (wrapper && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => render())
          observer.observe(wrapper)
        }
      })
      .catch(() => {
        // Si el script no carga, los formularios de email/contraseña siguen activos.
      })

    return () => {
      active = false
      observer?.disconnect()
      clipObserver?.disconnect()
    }
  }, [text])

  if (!GOOGLE_CLIENT_ID) return null

  return (
    <div ref={wrapperRef} className="mx-auto w-full max-w-[400px]">
      <div
        ref={containerRef}
        className={disabled ? 'pointer-events-none opacity-60' : undefined}
      />
    </div>
  )
}
