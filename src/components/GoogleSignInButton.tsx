import { useEffect, useRef } from 'react'
import { GOOGLE_CLIENT_ID } from '../config'

const SCRIPT_ID = 'google-gsi-client'
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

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

interface GoogleSignInButtonProps {
  /** Recibe el ID token (JWT) que hay que enviar al backend. */
  onCredential: (credential: string) => void
  disabled?: boolean
  text?: 'continue_with' | 'signin_with' | 'signup_with'
}

/**
 * Botón oficial de Google Identity Services.
 * Si no hay VITE_GOOGLE_CLIENT_ID no renderiza nada.
 */
export function GoogleSignInButton({
  onCredential,
  disabled = false,
  text = 'continue_with',
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const callbackRef = useRef(onCredential)
  callbackRef.current = onCredential

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let active = true

    loadGoogleScript()
      .then(() => {
        if (!active || !containerRef.current || !window.google?.accounts?.id) return

        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response.credential) callbackRef.current(response.credential)
          },
          ux_mode: 'popup',
        })

        containerRef.current.innerHTML = ''
        window.google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'left',
          locale: 'es',
        })
      })
      .catch(() => {
        // Si el script no carga, los formularios de email/contraseña siguen activos.
      })

    return () => {
      active = false
    }
  }, [text])

  if (!GOOGLE_CLIENT_ID) return null

  return (
    <div className="flex justify-center">
      <div
        ref={containerRef}
        className={disabled ? 'pointer-events-none opacity-60' : undefined}
      />
    </div>
  )
}
