import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Spinner, inputClass } from '../components/ui'
import { api } from '../lib/api'
import { formatPostDate, pluralize } from '../lib/format'
import { useSeo } from '../lib/seo'
import type { AudioCategory, AudioSort, AudioSound } from '../types'

const PAGE_SIZE = 20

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

/** Biblioteca pública de audios con reproductor y restricciones de descarga. */
export function AudioPage() {
  const [categories, setCategories] = useState<AudioCategory[]>([])
  const [sounds, setSounds] = useState<AudioSound[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [categoryID, setCategoryID] = useState<number | null>(null)
  const [sort, setSort] = useState<AudioSort>('reproducciones')
  const [hasMore, setHasMore] = useState(false)
  const [selected, setSelected] = useState<AudioSound | null>(null)

  const [searchParams] = useSearchParams()
  const audioRef = useRef<HTMLAudioElement>(null)
  const countedRef = useRef<number | null>(null)

  useSeo({
    title: 'Audios — JMV Fans',
    description: 'Escucha y comparte la biblioteca de audios del club.',
    path: '/audios',
  })

  // Debounce de la búsqueda.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [search])

  const load = useCallback(
    async (offset: number, append: boolean) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(null)
      try {
        const data = await api.listAudioSounds({
          q: query || undefined,
          categoria: categoryID ?? undefined,
          orden: sort,
          limite: PAGE_SIZE,
          offset,
        })
        setSounds((previous) => (append ? [...previous, ...data] : data))
        setHasMore(data.length === PAGE_SIZE)
      } catch (cause) {
        setError(messageOf(cause))
        if (!append) setSounds([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [categoryID, query, sort],
  )

  useEffect(() => {
    void load(0, false)
  }, [load])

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

  // Al elegir una pista se carga y se reproduce.
  useEffect(() => {
    const element = audioRef.current
    if (!element || !selected) return
    countedRef.current = null
    element.load()
    void element.play().catch(() => {
      // El navegador puede bloquear el autoplay; el usuario igual ve los controles.
    })
  }, [selected])

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((category) => [category.id, category.nombre]))
    return (id?: number | null) => (id ? map.get(id) ?? 'Sin categoría' : 'Sin categoría')
  }, [categories])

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

  const share = async (sound: AudioSound) => {
    setNotice(null)
    const url = `${window.location.origin}/audios?tema=${sound.id}`
    const shareData = {
      title: `${sound.nombre} — JMV Fans`,
      text: 'Escucha esta pista en la biblioteca del club.',
      url,
    }

    try {
      if (navigator.share) {
        await navigator.share(shareData)
      } else {
        const copied = await copyText(url)
        if (!copied) {
          setNotice(`Compartí este enlace: ${url}`)
          return
        }
        setNotice('Enlace copiado. Compartilo con quien quieras.')
      }
      // Solo el enlace a la página: nunca la URL directa del archivo.
      api.registerAudioExit(sound.id).catch(() => {})
    } catch (cause) {
      // Cancelar el diálogo nativo no es un error para el usuario.
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setNotice('No pudimos compartir la pista. Copiá el enlace desde la barra del navegador.')
    }
  }

  const loadMore = () => {
    if (loadingMore) return
    void load(sounds.length, true)
  }

  return (
    <section className="grunge">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Biblioteca</p>
          <h1 className="mt-2 font-display text-[clamp(2.8rem,7vw,5rem)] uppercase leading-none">
            Audios
          </h1>
          <p className="mt-3 text-mute">
            Escuchá las pistas del club. El archivo original no está disponible para descargar:
            solo puedes reproducirlo y compartir el enlace a esta biblioteca.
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
                src={selected.url}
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
              onClick={() => setCategoryID(null)}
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
                onClick={() => setCategoryID(category.id)}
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
                onChange={(event) => setSort(event.target.value as AudioSort)}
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

        {loading && (
          <div className="mt-10 grid place-items-center rounded-2xl border border-line bg-panel py-16">
            <Spinner label="Cargando audios…" />
          </div>
        )}

        {!loading && sounds.length === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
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
          <ul className="mt-8 space-y-3">
            {sounds.map((sound, index) => {
              const active = selected?.id === sound.id
              return (
                <li key={sound.id}>
                  <article
                    className={`flex flex-col gap-3 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center ${
                      active ? 'border-brand/60 bg-brand/5' : 'border-line bg-panel'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlay(sound)}
                      aria-label={active ? `Pausar ${sound.nombre}` : `Reproducir ${sound.nombre}`}
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border transition-colors ${
                        active
                          ? 'border-brand bg-brand text-ink'
                          : 'border-line text-paper hover:border-brand hover:text-brand'
                      }`}
                    >
                      {active ? (
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                          <rect x="6" y="4" width="4" height="16" rx="1.2" />
                          <rect x="14" y="4" width="4" height="16" rx="1.2" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                          <path d="M8 4.5v15l12-7.5z" />
                        </svg>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-mute">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <h2 className="truncate font-bold">{sound.nombre}</h2>
                      </div>
                      {sound.descripcion && (
                        <p className="mt-1 line-clamp-2 text-sm text-mute">{sound.descripcion}</p>
                      )}
                      <p className="mt-1 text-xs uppercase tracking-wide text-mute">
                        {categoryName(sound.categoria_id)}
                        {sound.formato ? ` · ${sound.formato}` : ''}
                        {' · '}
                        {formatDuration(sound.duracion_seg)}
                        {' · '}
                        {formatPlays(sound.reproducciones)}{' '}
                        {pluralize(sound.reproducciones, 'reproducción', 'reproducciones')}
                        {' · '}
                        {formatPostDate(sound.creado_en)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void share(sound)}
                        className="rounded-md border border-line px-3 py-2 text-sm font-bold text-mute transition-colors hover:border-brand hover:text-brand"
                      >
                        Compartir
                      </button>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}

        {!loading && hasMore && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
            >
              {loadingMore ? 'Cargando…' : 'Cargar más'}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
