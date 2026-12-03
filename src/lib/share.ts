import { SITE_URL } from './seo'

/**
 * Enlace directo a una publicación, listo para compartir por link o QR.
 * La ruta pública `/publicaciones/:id` debe existir en el SPA (fallback ya
 * configurado en `public/_redirects`) para que el enlace funcione al recargar.
 */
export function postShareUrl(postId: number): string {
  return `${SITE_URL}/publicaciones/${postId}`
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

interface WebShareData {
  title: string
  text: string
  url: string
}

type WebShareNavigator = Navigator & { share?: (data: WebShareData) => Promise<void> }

/**
 * Comparte una publicación: usa la Web Share API del dispositivo (nativo de
 * WhatsApp/Telegram/Sistema) y, si no está disponible, copia el link al
 * portapapeles como fallback.
 */
export async function sharePost(postId: number, title: string, text: string): Promise<ShareOutcome> {
  const url = postShareUrl(postId)

  const nav = navigator as WebShareNavigator
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title, text, url })
      return 'shared'
    } catch (error) {
      // El usuario canceló el sheet/modal de compartir: no es un error.
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
    }
  }

  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
