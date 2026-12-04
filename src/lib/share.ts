import { SITE_NAME, SITE_URL } from './seo'

/**
 * Enlace directo a una publicación, listo para compartir por link o QR.
 * La ruta pública `/publicaciones/:id` debe existir en el SPA (fallback ya
 * configurado en `public/_redirects`) para que el enlace funcione al recargar.
 */
export function postShareUrl(postId: number): string {
  return `${SITE_URL}/publicaciones/${postId}`
}

/** Enlace público de registro, sin códigos ni seguimiento de referidos. */
export function registrationUrl(): string {
  return `${SITE_URL}/register`
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

interface WebShareData {
  title: string
  text: string
  url: string
}

type WebShareNavigator = Navigator & { share?: (data: WebShareData) => Promise<void> }

/** Copia texto al portapapeles con respaldo para navegadores sin Clipboard API. */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Continúa con el respaldo basado en un textarea temporal.
  }

  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-9999px'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

/**
 * Comparte un enlace con la Web Share API del dispositivo (nativo de
 * WhatsApp/Telegram/Sistema) y, si no está disponible, copia al portapapeles.
 */
async function shareUrl(data: WebShareData): Promise<ShareOutcome> {
  const nav = navigator as WebShareNavigator
  if (typeof nav.share === 'function') {
    try {
      await nav.share(data)
      return 'shared'
    } catch (error) {
      // El usuario canceló el sheet/modal de compartir: no es un error.
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
    }
  }

  return (await copyText(data.url)) ? 'copied' : 'failed'
}

/** Comparte una publicación. */
export async function sharePost(postId: number, title: string, text: string): Promise<ShareOutcome> {
  return shareUrl({ title, text, url: postShareUrl(postId) })
}

/** Comparte el enlace público de registro del club. */
export async function shareRegistration(): Promise<ShareOutcome> {
  return shareUrl({
    title: `Únete a ${SITE_NAME}`,
    text: `Únete al club de fans en ${SITE_NAME}. Regístrate aquí:`,
    url: registrationUrl(),
  })
}
