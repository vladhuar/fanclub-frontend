/**
 * Genera un `index.html` por ruta después de `vite build`.
 *
 * El sitio es una SPA: sin esto, todas las rutas devuelven el HTML del inicio y
 * su canonical. Cloudflare Pages sirve los archivos estáticos antes del
 * fallback `/* /index.html 200`, así que cada `dist/<ruta>/index.html` se
 * entrega con su propio título, descripción, canonical y Open Graph. Google
 * sigue renderizando la app; esto mejora el primer rastreo y los enlaces
 * compartidos en redes, que no ejecutan JavaScript.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const DIST = 'dist'
const SITE = (process.env.VITE_SITE_URL || 'https://josemaderovfans.website').replace(/\/+$/, '')

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Recorta el texto sin cortar palabras, para el `meta description`. */
const clamp = (value, max = 160) => {
  const clean = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length <= max) return clean

  const sentence = clean.match(/^.{60,}?[.!?](?=\s|$)/)
  if (sentence && sentence[0].length <= max) return sentence[0]

  const cut = clean.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${cut.slice(0, space > 40 ? space : max).trimEnd()}…`
}

const template = await readFile(join(DIST, 'index.html'), 'utf8')
const discography = JSON.parse(await readFile(join(DIST, 'data', 'discography.json'), 'utf8'))
const releases = Array.isArray(discography.releases) ? discography.releases : []

const pages = [
  {
    path: '/feed',
    title: 'Publicaciones de la comunidad — JMV Fans',
    description:
      'Historias, fotos y proyectos que comparten los fans de José Madero en la comunidad de JMV Fans.',
    heading: 'Publicaciones de la comunidad',
    intro:
      'Historias, fotos y proyectos que comparten los fans de José Madero en el club.',
  },
  {
    path: '/discografia',
    title: 'Discografía de José Madero: álbumes, singles y colaboraciones — JMV Fans',
    description:
      'Discografía completa de José Madero: Carmesí, Noche, Alba, Psalmos, Giallo, Sarajevo y Querido..., con tracklist y enlaces para escuchar cada disco.',
    heading: 'Discografía de José Madero',
    intro:
      'Todos los discos de José Madero como solista, sus sencillos y lanzamientos independientes, con tracklist y reproductor.',
  },
  {
    path: '/audios',
    title: 'Audios y covers de José Madero — JMV Fans',
    description:
      'Audios y covers de José Madero compartidos por la comunidad: cortos para stickers, tonos de llamada y grabaciones de los fans del club.',
    heading: 'Audios y covers de José Madero',
    intro:
      'Audios y covers de José Madero compartidos por la comunidad: cortos para crear stickers con sonido, tonos de llamada y grabaciones de los fans del club.',
  },
  {
    path: '/en-vivo',
    title: 'José Madero en vivo — JMV Fans',
    description:
      'Estación en directo de la comunidad de fans de José Madero, con chat en vivo de YouTube.',
    heading: 'José Madero en vivo',
    intro:
      'José Madero en vivo: la estación del club con programación y transmisiones para la comunidad maderista.',
  },
  {
    path: '/sobre',
    title: 'Quién es José Madero: biografía, discos y el fan club — JMV Fans',
    description:
      'Quién es José Madero: su etapa en Panda, su carrera como solista, los discos y la banda que lo acompaña. Conoce también el fan club no oficial JMV Fans.',
    heading: 'Quién es José Madero',
    intro:
      'José Madero Vizcaíno es un cantante, compositor y abogado mexicano: vocalista de Panda y artista solista desde 2016.',
  },
  {
    path: '/privacidad',
    title: 'Política de privacidad — JMV Fans',
    description:
      'Cómo JMV Fans recopila, usa y protege tus datos, incluido el inicio de sesión con Google.',
    heading: 'Política de privacidad',
    intro:
      'Cómo JMV Fans recopila, usa y protege tus datos, incluido el inicio de sesión con Google.',
  },
  ...releases.map((release) => ({
    path: `/discografia/${release.id}`,
    title: `${release.title} de José Madero${
      release.year ? ` (${release.year})` : ''
    }: canciones y detalles — JMV Fans`,
    description: clamp(
      release.summary ??
        release.description ??
        `${release.title} en la discografía de José Madero: tracklist y detalles del lanzamiento.`,
    ),
    heading: `${release.title} de José Madero`,
    intro:
      release.summary ??
      release.description ??
      `${release.title} en la discografía de José Madero.`,
  })),
]

/** Reemplaza un patrón obligatorio y avisa si el template cambió. */
function replaceOnce(html, pattern, replacement, label) {
  if (!pattern.test(html)) {
    throw new Error(`prerender: no se encontró ${label} en dist/index.html`)
  }
  return html.replace(pattern, replacement)
}

function render(page) {
  const url = `${SITE}${page.path}`
  const title = escapeHtml(page.title)
  const description = escapeHtml(page.description)

  let html = template

  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`, 'el título')
  html = replaceOnce(
    html,
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="description" content="${description}" />`,
    'la meta description',
  )
  html = replaceOnce(
    html,
    /<link rel="canonical" href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${url}" />`,
    'el canonical',
  )
  html = replaceOnce(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${title}" />`,
    'og:title',
  )
  html = replaceOnce(
    html,
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:description" content="${description}" />`,
    'og:description',
  )
  html = replaceOnce(
    html,
    /<meta property="og:url" content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${url}" />`,
    'og:url',
  )
  html = replaceOnce(
    html,
    /<meta name="twitter:title" content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${title}" />`,
    'twitter:title',
  )
  html = replaceOnce(
    html,
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:description" content="${description}" />`,
    'twitter:description',
  )

  // Texto de respaldo para rastreadores que no ejecutan JavaScript.
  html = html.replace(
    '<body>',
    `<body>
    <noscript>
      <h1>${escapeHtml(page.heading)}</h1>
      <p>${escapeHtml(page.intro)}</p>
      <p><a href="${url}">${escapeHtml(page.title)}</a></p>
    </noscript>`,
  )

  return html
}

let written = 0

for (const page of pages) {
  // Cloudflare Pages sirve `/sobre` desde `sobre.html` sin redirigir a `/sobre/`,
  // así el canonical y la URL real coinciden. Con `<ruta>/index.html` Pages
  // añadiría una barra final.
  const file = join(DIST, `${page.path.replace(/^\//, '')}.html`)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, render(page), 'utf8')
  written += 1
}

console.log(`prerender: ${written} rutas con HTML propio`)
