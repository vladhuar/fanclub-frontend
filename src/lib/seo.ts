import { useEffect } from 'react'

/**
 * URL pública del sitio sin barra final. Se puede sobreescribir con
 * `VITE_SITE_URL`; el valor por defecto es el dominio de producción.
 */
export const SITE_URL = (
  (import.meta.env.VITE_SITE_URL as string | undefined)?.trim() ||
  'https://josemaderovfans.website'
).replace(/\/+$/, '')

export const SITE_NAME = 'JMV Fans'

/** Imagen de respaldo para Open Graph y Twitter Cards (1200×630 ideal). */
export const DEFAULT_SEO_IMAGE = `${SITE_URL}/querido.jpg`

export interface SeoOptions {
  /** Título que se muestra en la pestaña y en los resultados de búsqueda. */
  title: string
  /** Descripción breve; se reutiliza en Open Graph y Twitter. */
  description?: string
  /** Ruta canónica (por ejemplo `/discografia`). Si se omite, usa la actual. */
  path?: string
  /** Imagen social absoluta o relativa al sitio. */
  image?: string
  /** Tipo Open Graph. */
  type?: 'website' | 'article' | 'profile'
  /** Marca la página como privada para que no se indexe. */
  noindex?: boolean
}

function absoluteUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) return value
  return `${SITE_URL}${value.startsWith('/') ? '' : '/'}${value}`
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function upsertLink(rel: string, href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!element) {
    element = document.createElement('link')
    element.setAttribute('rel', rel)
    document.head.appendChild(element)
  }
  element.setAttribute('href', href)
}

/**
 * Actualiza el título, la descripción, el canonical y las etiquetas sociales de
 * la página actual. Es intencionalmente ligero: no agrega dependencias y cada
 * página lo llama de forma explícita para que los metadatos nunca queden
 * obsoletos al navegar dentro de la SPA.
 */
export function useSeo({
  title,
  description,
  path,
  image,
  type = 'website',
  noindex = false,
}: SeoOptions): void {
  useEffect(() => {
    const canonicalPath = path ?? `${window.location.pathname}${window.location.search}`
    const canonical = absoluteUrl(canonicalPath)
    const imageUrl = absoluteUrl(image ?? DEFAULT_SEO_IMAGE)

    document.title = title
    if (description) upsertMeta('name', 'description', description)

    upsertMeta(
      'name',
      'robots',
      noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
    )
    upsertLink('canonical', canonical)

    upsertMeta('property', 'og:site_name', SITE_NAME)
    upsertMeta('property', 'og:title', title)
    if (description) upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:type', type)
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('property', 'og:image', imageUrl)
    upsertMeta('property', 'og:locale', 'es_MX')

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', title)
    if (description) upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', imageUrl)
  }, [title, description, path, image, type, noindex])
}
