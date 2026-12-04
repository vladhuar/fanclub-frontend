export type SocialNetwork =
  | 'tiktok'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'youtube'
  | 'spotify'
  | 'other'

export type TextSegment =
  | { type: 'text'; value: string }
  | { type: 'link'; value: string; href: string; network: SocialNetwork }

// Detecta enlaces con protocolo o que empiezan por www. Evita espacios y
// etiquetas HTML. La puntuación final se recorta después.
const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"']+/gi

/** Identifica la red social a partir del host, para futuros iconos. */
export function socialNetworkForHost(hostname: string): SocialNetwork {
  const host = hostname.toLowerCase().replace(/^www\./, '')

  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok'
  if (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com') ||
    host === 'fb.watch'
  ) {
    return 'facebook'
  }
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram'
  if (
    host === 'x.com' ||
    host.endsWith('.x.com') ||
    host === 'twitter.com' ||
    host.endsWith('.twitter.com')
  ) {
    return 'x'
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    return 'youtube'
  }
  if (host === 'spotify.com' || host.endsWith('.spotify.com')) return 'spotify'

  return 'other'
}

/** Quita la puntuación que suele acompañar a un enlace dentro de una frase. */
function trimUrl(raw: string): string {
  let value = raw.replace(/[.,;:!?]+$/g, '')

  // Conserva los paréntesis que forman parte de la URL y quita los de cierre
  // que en realidad son puntuación de la frase.
  while (value.endsWith(')')) {
    const opens = (value.match(/\(/g) ?? []).length
    const closes = (value.match(/\)/g) ?? []).length
    if (closes <= opens) break
    value = value.slice(0, -1)
  }

  return value.replace(/['"\]}]+$/g, '')
}

/** Normaliza el enlace y descarta esquemas que no sean http/https. */
function normalizeUrl(raw: string): string | null {
  const trimmed = trimUrl(raw)
  if (!trimmed) return null

  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed

  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname) return null
    return url.toString()
  } catch {
    return null
  }
}

/**
 * Divide un texto en fragmentos normales y enlaces seguros. Los enlaces se
 * muestran con el texto original y se abren en otra pestaña.
 */
export function parseTextSegments(text: string): TextSegment[] {
  const segments: TextSegment[] = []
  let lastIndex = 0

  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0]
    const index = match.index ?? 0

    if (index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, index) })
    }

    const href = normalizeUrl(raw)
    if (href) {
      const host = new URL(href).hostname
      segments.push({
        type: 'link',
        value: trimUrl(raw),
        href,
        network: socialNetworkForHost(host),
      })
    } else {
      segments.push({ type: 'text', value: raw })
    }

    lastIndex = index + raw.length
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return segments
}
