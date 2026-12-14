import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ActionMenu } from '../components/ActionMenu'
import { Alert, Spinner, inputClass } from '../components/ui'
import { api } from '../lib/api'
import { formatPostDate, pluralize } from '../lib/format'
import { useSeo } from '../lib/seo'
import type { AudioCategory, AudioSort, AudioSound } from '../types'

const PAGE_SIZE = 12

const SORTS: Array<{ value: AudioSort; label: string }> = [
  { value: 'reproducciones', label: 'Más escuchados' },
  { value: 'recientes', label: 'Más recientes' },
  { value: 'salidas', label: 'Más compartidos' },
]

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'No pudimos completar la operación.'
}

/** Duración de la pista en mm:ss (o h:mm:ss). */
function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
  }
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function formatPlays(count: number): string {
  return new Intl.NumberFormat('es').format(count)
}

/** Nombre de archivo seguro para la descarga. */
function safeFilename(name: string, format?: string | null): string {
  const base =
    name
      .trim()
      .replace(/[^\p{L}\p{N}._-]+/gu, '-')
      .replace(/^[-_.]+|[-_.]+$/g, '') || 'audio'
  const extension = (format ?? 'mp3').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp3'
  return `${base}.${extension}`
}

/** Tipo MIME del archivo según el formato de la pista. */
function audioMimeType(format?: string | null): string {
  const known: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/x-m4a',
    mp4: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    flac: 'audio/flac',
    webm: 'audio/webm',
  }
  return known[(format ?? 'mp3').toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Descarga la pista desde la URL firmada y la convierte en un `File` para que
 * la Web Share API pueda compartir el archivo en sí, no solo el enlace.
 */
async function fetchAudioFile(
  url: string,
  filename: string,
  format?: string | null,
): Promise<File> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`No se pudo preparar el audio (${response.status}).`)
  }
  const blob = await response.blob()
  // Se fuerza el MIME según el formato de la pista: si el storage responde
  // `application/octet-stream`, `navigator.canShare({ files })` lo rechaza.
  return new File([blob], filename, { type: audioMimeType(format) })
}

/** Dispara la descarga de una URL sin navegar fuera de la página. */
function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

/** Descarga un Blob ya preparado sin volver a pedirlo al storage. */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  triggerDownload(url, filename)
  // Se libera después para no cortar la descarga en curso.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Copia un texto con la Clipboard API y, si el navegador la bloquea, con el
 * fallback clásico. La API puede quedar pendiente sin gesto de usuario, así que
 * se acota con un timeout.
 */
async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await Promise.race([
        navigator.clipboard.writeText(text),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('clipboard timeout')), 1500),
        ),
      ])
      return true
    } catch {
      // Se intenta el fallback síncrono.
    }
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
    document.body.removeChild(area)
    return copied
  } catch {
    return false
  }
}

/** Biblioteca pública de audios: escucha libre, compartir/descargar registrados. */
export function AudioPage() {
  const [categories, setCategories] = useState<AudioCategory[]>([])
  const [sounds, setSounds] = useState<AudioSound[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [categoryID, setCategoryID] = useState<number | null>(null)
  const [sort, setSort] = useState<AudioSort>('reproducciones')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [selected, setSelected] = useState<AudioSound | null>(null)
  const [streamURL, setStreamURL] = useState<string | null>(null)
  const [sharingId, setSharingId] = useState<number | null>(null)

  const { user, ready } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const audioRef = useRef<HTMLAudioElement>(null)
  const countedRef = useRef<number | null>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  useSeo({
    title: 'Audios — JMV Fans',
    description: 'Escucha y comparte la biblioteca de audios del club.',
    path: '/audios',
  })

  // Debounce de la búsqueda. Cada cambio de filtro vuelve a la primera página.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(0)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  const load = useCallback(
    async (pageNumber: number) => {
      setLoading(true)
      setError(null)
      try {
        const data = await api.listAudioSounds({
          q: query || undefined,
          categoria: categoryID ?? undefined,
          orden: sort,
          limite: PAGE_SIZE,
          offset: pageNumber * PAGE_SIZE,
        })
        setSounds(data)
        setHasMore(data.length === PAGE_SIZE)
      } catch (cause) {
        setError(messageOf(cause))
        setSounds([])
        setHasMore(false)
      } finally {
        setLoading(false)
      }
    },
    [categoryID, query, sort],
  )

  useEffect(() => {
    void load(page)
  }, [load, page])

  // Al cambiar de página se vuelve al inicio del catálogo.
  useEffect(() => {
    if (page === 0) return
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [page])

  useEffect(() => {
    api
      .listAudioCategories()
      .then(setCategories)
      .catch(() => {
        // Sin categorías el catálogo sigue funcionando.
      })
  }, [])

  // Enlace compartido: /audios?tema={id} abre esa pista.
  useEffect(() => {
    const raw = searchParams.get('tema')
    if (!raw) return
    const id = Number(raw)
    if (!Number.isInteger(id) || id <= 0) return

    let active = true
    api
      .getAudioSound(id)
      .then((sound) => {
        if (active) setSelected(sound)
      })
      .catch(() => {
        // Si la pista ya no está disponible se ignora el parámetro.
      })
    return () => {
      active = false
    }
    // Solo al montar: los cambios posteriores de la URL no deben reiniciar el audio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Al elegir una pista se pide una URL firmada de corta duración. El cliente
  // nunca recibe la ubicación interna del archivo.
  useEffect(() => {
    if (!selected) {
      setStreamURL(null)
      return
    }

    let active = true
    setStreamURL(null)
    api
      .getAudioStream(selected.id)
      .then(({ url }) => {
        if (active) setStreamURL(url)
      })
      .catch(() => {
        if (active) setNotice('No pudimos cargar la pista. Intentá de nuevo.')
      })
    return () => {
      active = false
    }
  }, [selected?.id])

  // Cuando llega la URL firmada se carga y se reproduce.
  useEffect(() => {
    const element = audioRef.current
    if (!element || !streamURL) return
    countedRef.current = null
    element.load()
    void element.play().catch(() => {
      // El navegador puede bloquear el autoplay; el usuario igual ve los controles.
    })
  }, [streamURL])

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((category) => [category.id, category.nombre]))
    return (id?: number | null) => (id ? map.get(id) ?? 'Sin categoría' : 'Sin categoría')
  }, [categories])

  /** Si el navegador puede adjuntar archivos al menú nativo de compartir. */
  const canShareFiles = useMemo(() => {
    if (typeof navigator === 'undefined') return false
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false
    }
    try {
      return navigator.canShare({ files: [new File([''], 'audio.mp3', { type: 'audio/mpeg' })] })
    } catch {
      return false
    }
  }, [])

  /** Compartir y descargar requieren una cuenta registrada. */
  const ensureSession = () => {
    if (!ready) return false
    if (!user) {
      navigate('/register')
      return false
    }
    return true
  }

  const handlePlay = (sound: AudioSound) => {
    setNotice(null)
    if (selected?.id === sound.id) {
      const element = audioRef.current
      if (!element) return
      if (element.paused) void element.play().catch(() => {})
      else element.pause()
      return
    }
    setSelected(sound)
  }

  const handleAudioPlay = () => {
    if (!selected || countedRef.current === selected.id) return
    countedRef.current = selected.id
    api.registerAudioPlay(selected.id).catch(() => {
      // El contador es best-effort: no debe interrumpir la reproducción.
    })
  }

  /** Enlace público de la pista, usado para compartir por WhatsApp o copiar. */
  const pageLink = (sound: AudioSound) => `${window.location.origin}/audios?tema=${sound.id}`

  /**
   * Comparte el audio como archivo con la Web Share API nivel 2. Si el
   * navegador no permite adjuntar archivos (por ejemplo WhatsApp Web), el
   * audio se descarga para adjuntarlo a mano.
   */
  const shareFile = async (sound: AudioSound) => {
    if (!ensureSession()) return
    setNotice(null)
    setSharingId(sound.id)

    const filename = safeFilename(sound.nombre, sound.formato)
    const title = `${sound.nombre} — JMV Fans`
    const text = 'Escucha esta pista en la biblioteca del club.'

    try {
      // URL firmada de descarga: sirve tanto para compartir como para descargar.
      let downloadURL: string | null = null
      try {
        const { url } = await api.getAudioDownload(sound.id)
        downloadURL = url
      } catch {
        // Sin URL firmada no se puede preparar el archivo.
      }

      if (!downloadURL) {
        setNotice('No pudimos preparar el audio. Intentá de nuevo.')
        return
      }

      let file: File | null = null
      if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
        try {
          file = await fetchAudioFile(downloadURL, filename, sound.formato)
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title, text })
            api.registerAudioExit(sound.id).catch(() => {})
            setNotice('Audio compartido.')
            return
          }
        } catch (cause) {
          // Cancelar el diálogo nativo no es un error para el usuario.
          if (cause instanceof DOMException && cause.name === 'AbortError') return
          // Sin CORS, archivo demasiado grande o permiso denegado: se descarga.
        }
      }

      // Navegador que no comparte archivos (p. ej. WhatsApp Web): se descarga.
      if (file) {
        downloadBlob(file, filename)
      } else {
        triggerDownload(downloadURL, filename)
      }
      api.registerAudioExit(sound.id).catch(() => {})
      setNotice('Archivo descargado. Adjuntalo en WhatsApp Web con el clip.')
    } catch (cause) {
      setNotice(messageOf(cause))
    } finally {
      setSharingId(null)
    }
  }

  /** Abre WhatsApp (app o Web) con el enlace de la pista; no adjunta archivo. */
  const shareWhatsApp = (sound: AudioSound) => {
    if (!ensureSession()) return
    setNotice(null)
    const message = `${sound.nombre} — escuchalo en JMV Fans: ${pageLink(sound)}`
    const target = `https://wa.me/?text=${encodeURIComponent(message)}`
    window.open(target, '_blank', 'noopener,noreferrer')
    api.registerAudioExit(sound.id).catch(() => {})
  }

  /** Copia el enlace de la pista al portapapeles. */
  const copyLink = async (sound: AudioSound) => {
    if (!ensureSession()) return
    setNotice(null)
    const url = pageLink(sound)
    if (await copyText(url)) {
      setNotice('Enlace copiado. Pegalo en el chat que quieras.')
      api.registerAudioExit(sound.id).catch(() => {})
    } else {
      setNotice(`Copiá este enlace: ${url}`)
    }
  }

  const download = async (sound: AudioSound) => {
    if (!ensureSession()) return
    setNotice(null)
    try {
      // La descarga también usa una URL firmada y ligada a la sesión.
      const { url } = await api.getAudioDownload(sound.id)
      triggerDownload(url, safeFilename(sound.nombre, sound.formato))
      setNotice(`Descarga iniciada: ${sound.nombre}.`)
      api.registerAudioExit(sound.id).catch(() => {})
    } catch (cause) {
      setNotice(messageOf(cause))
    }
  }

  const selectCategory = (id: number | null) => {
    setCategoryID(id)
    setPage(0)
  }

  const changeSort = (value: AudioSort) => {
    setSort(value)
    setPage(0)
  }

  return (
    <section className="grunge">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Biblioteca</p>
          <h1 className="mt-2 font-display text-[clamp(2.8rem,7vw,5rem)] uppercase leading-none">
            Audios y <span className="text-brand">covers</span>
          </h1>
          <p className="mt-3 text-mute">
            Audios y covers de José Madero compartidos por la comunidad: cortos para crear
            stickers con sonido, tonos de llamada y grabaciones de los fans del club.
          </p>
        </div>

        {selected && (
          <div className="sticky top-[72px] z-30 mt-8 rounded-2xl border border-brand/40 bg-panel/95 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{selected.nombre}</p>
                <p className="truncate text-xs uppercase tracking-wide text-mute">
                  {categoryName(selected.categoria_id)}
                  {selected.formato ? ` · ${selected.formato}` : ''}
                </p>
              </div>
              <audio
                ref={audioRef}
                src={streamURL ?? undefined}
                controls
                controlsList="nodownload noplaybackrate"
                preload="metadata"
                onPlay={handleAudioPlay}
                onContextMenu={(event) => event.preventDefault()}
                onDragStart={(event) => event.preventDefault()}
                className="w-full max-w-md"
              >
                Tu navegador no permite reproducir audio.
              </audio>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="w-full lg:max-w-sm">
            <span className="sr-only">Buscar audios</span>
            <input
              type="search"
              className={inputClass}
              placeholder="Buscar por nombre…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectCategory(null)}
              aria-pressed={categoryID === null}
              className={`rounded-md border px-3 py-2 text-sm font-bold transition-colors ${
                categoryID === null
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-line text-mute hover:border-brand/60 hover:text-paper'
              }`}
            >
              Todas
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category.id)}
                aria-pressed={categoryID === category.id}
                className={`rounded-md border px-3 py-2 text-sm font-bold transition-colors ${
                  categoryID === category.id
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-line text-mute hover:border-brand/60 hover:text-paper'
                }`}
              >
                {category.nombre}
              </button>
            ))}

            <label className="text-xs font-bold uppercase tracking-wide text-mute">
              <span className="sr-only">Orden</span>
              <select
                value={sort}
                onChange={(event) => changeSort(event.target.value as AudioSort)}
                className="rounded-md border border-line bg-ink px-3 py-2 text-sm font-bold text-paper focus:border-brand focus:outline-none"
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {notice && (
          <div className="mt-5">
            <Alert tone="info">{notice}</Alert>
          </div>
        )}
        {error && (
          <div className="mt-5">
            <Alert tone="error">{error}</Alert>
          </div>
        )}

        <div ref={resultsRef} className="scroll-mt-24" />

        {loading && (
          <div className="mt-6 grid place-items-center rounded-2xl border border-line bg-panel py-16">
            <Spinner label="Cargando audios…" />
          </div>
        )}

        {!loading && sounds.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
            <p className="font-display text-3xl uppercase">
              {query || categoryID ? 'Sin resultados' : 'Todavía no hay audios'}
            </p>
            <p className="mt-3 text-mute">
              {query || categoryID
                ? 'Prueba con otro término o cambia la categoría.'
                : 'La biblioteca se irá llenando con las pistas del club.'}
            </p>
          </div>
        )}

        {!loading && sounds.length > 0 && (
          <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sounds.map((sound) => {
              const active = selected?.id === sound.id
              return (
                <li key={sound.id} className="h-full">
                  <article
                    className={`flex h-full flex-col rounded-xl border p-4 transition-colors ${
                      active ? 'border-brand/60 bg-brand/5' : 'border-line bg-panel'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => handlePlay(sound)}
                        aria-label={active ? `Pausar ${sound.nombre}` : `Reproducir ${sound.nombre}`}
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition-colors ${
                          active
                            ? 'border-brand bg-brand text-ink'
                            : 'border-line text-paper hover:border-brand hover:text-brand'
                        }`}
                      >
                        {active ? (
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                            <rect x="6" y="4" width="4" height="16" rx="1.2" />
                            <rect x="14" y="4" width="4" height="16" rx="1.2" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                            <path d="M8 4.5v15l12-7.5z" />
                          </svg>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-bold" title={sound.nombre}>
                          {sound.nombre}
                        </h2>
                        <p className="mt-0.5 truncate text-[11px] uppercase tracking-wide text-mute">
                          {categoryName(sound.categoria_id)}
                          {sound.formato ? ` · ${sound.formato}` : ''}
                          {' · '}
                          {formatDuration(sound.duracion_seg)}
                        </p>
                      </div>
                    </div>

                    {sound.descripcion && (
                      <p className="mt-3 line-clamp-2 text-sm text-mute">{sound.descripcion}</p>
                    )}

                    <div className="mt-auto pt-4">
                      <p className="text-[11px] uppercase tracking-wide text-mute">
                        {formatPlays(sound.reproducciones)}{' '}
                        {pluralize(sound.reproducciones, 'reproducción', 'reproducciones')}
                        {' · '}
                        {formatPostDate(sound.creado_en)}
                      </p>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <ActionMenu
                          label="Compartir"
                          busy={sharingId === sound.id}
                          busyLabel="Preparando…"
                          size="sm"
                          triggerClassName="w-full justify-between border border-line text-mute hover:border-brand hover:text-brand"
                          items={[
                            {
                              id: 'archivo',
                              label: 'Compartir archivo',
                              detail: canShareFiles
                                ? 'Abre el menú del sistema para adjuntar el audio.'
                                : 'Tu navegador no adjunta archivos: se descargará.',
                              onSelect: () => void shareFile(sound),
                            },
                            {
                              id: 'whatsapp',
                              label: 'Enviar por WhatsApp',
                              detail: 'Abre WhatsApp con el enlace de la pista.',
                              onSelect: () => shareWhatsApp(sound),
                            },
                            {
                              id: 'copiar',
                              label: 'Copiar enlace',
                              detail: 'Copia la URL para pegarla donde quieras.',
                              onSelect: () => void copyLink(sound),
                            },
                          ]}
                        />
                        <button
                          type="button"
                          onClick={() => void download(sound)}
                          className="rounded-md border border-line px-3 py-2 text-xs font-bold text-mute transition-colors hover:border-brand hover:text-brand"
                        >
                          Descargar
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}

        {!loading && (page > 0 || hasMore) && (
          <div className="mt-8 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={page === 0}
              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="min-w-24 text-center text-sm font-bold uppercase tracking-wide text-mute">
              Página {page + 1}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={!hasMore}
              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
