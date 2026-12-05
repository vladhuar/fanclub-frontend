import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Spinner, inputClass } from '../ui'
import { api, uploadFileToStorage } from '../../lib/api'
import type {
  AudioCategory,
  AudioSound,
  AudioSoundInput,
  AudioStatus,
  UpdateAudioSoundInput,
} from '../../types'

const MAX_SOUNDS = 100
const PAGE_SIZE = 12

const STATUS_LABELS: Record<AudioStatus, string> = {
  activo: 'Activo',
  inactivo: 'Oculto',
  eliminado: 'Eliminado',
}

const FORMAT_BY_MIME: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/opus': 'opus',
  'audio/webm': 'webm',
}

const MIME_BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  opus: 'audio/opus',
  webm: 'audio/webm',
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'No pudimos completar la operación.'
}

function fileFormat(file: File): string | null {
  const mime = file.type.toLowerCase()
  if (FORMAT_BY_MIME[mime]) return FORMAT_BY_MIME[mime]
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return MIME_BY_EXT[extension] ? extension : null
}

function fileMime(file: File): string {
  if (file.type) return file.type
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return MIME_BY_EXT[extension] ?? 'audio/mpeg'
}

/** Lee la duración del archivo en el navegador (segundos). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    const cleanup = (value: number | null) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      cleanup(Number.isFinite(audio.duration) ? audio.duration : null)
    }
    audio.onerror = () => cleanup(null)
    audio.src = url
  })
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function payloadFor(sound: AudioSound, estado?: AudioStatus): UpdateAudioSoundInput {
  return {
    url: sound.url ?? '',
    nombre: sound.nombre,
    descripcion: sound.descripcion ?? null,
    formato: sound.formato ?? null,
    duracion_seg: sound.duracion_seg ?? null,
    tamano_bytes: sound.tamano_bytes ?? null,
    categoria_id: sound.categoria_id ?? null,
    ...(estado ? { estado } : {}),
  }
}

/** Pestaña de administración de la biblioteca de audios. */
export function AudioAdminPanel() {
  const [categories, setCategories] = useState<AudioCategory[]>([])
  const [sounds, setSounds] = useState<AudioSound[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [page, setPage] = useState(0)

  // Categorías.
  const [newCategory, setNewCategory] = useState('')
  const [editingCategory, setEditingCategory] = useState<{ id: number; nombre: string } | null>(null)

  // Alta de sonido.
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [categoryID, setCategoryID] = useState<number | ''>('')

  // Edición de sonido.
  const [editing, setEditing] = useState<AudioSound | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editCategory, setEditCategory] = useState<number | ''>('')

  // Previsualización: la administración reproduce el archivo para comprobarlo.
  // Usa una URL firmada temporal, igual que la biblioteca pública.
  const [preview, setPreview] = useState<AudioSound | null>(null)
  const [previewURL, setPreviewURL] = useState<string | null>(null)
  const previewRef = useRef<HTMLAudioElement>(null)

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((category) => [category.id, category.nombre]))
    return (id?: number | null) => (id ? map.get(id) ?? 'Sin categoría' : 'Sin categoría')
  }, [categories])

  const pageCount = Math.max(1, Math.ceil(sounds.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleSounds = useMemo(
    () => sounds.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE),
    [sounds, currentPage],
  )

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount - 1))
  }, [pageCount])

  const loadCategories = useCallback(async () => {
    const data = await api.listAudioCategories(true)
    setCategories(data)
  }, [])

  const loadSounds = useCallback(async () => {
    const collected: AudioSound[] = []
    let offset = 0
    for (;;) {
      const page = await api.listAudioSounds({ estado: 'todos', limite: MAX_SOUNDS, offset })
      collected.push(...page)
      offset += page.length
      if (page.length < MAX_SOUNDS) break
    }
    setSounds(collected)
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      await Promise.all([loadCategories(), loadSounds()])
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setLoading(false)
    }
  }, [loadCategories, loadSounds])

  useEffect(() => {
    void reload()
  }, [reload])

  // Al elegir una pista se pide una URL firmada de corta duración para poder
  // escucharla, incluso si está oculta (la administración manda su sesión).
  useEffect(() => {
    if (!preview) {
      setPreviewURL(null)
      return
    }

    let active = true
    setPreviewURL(null)
    api
      .getAudioStream(preview.id)
      .then(({ url }) => {
        if (active) setPreviewURL(url)
      })
      .catch(() => {
        if (active) setError('No pudimos cargar la pista para reproducirla.')
      })
    return () => {
      active = false
    }
  }, [preview?.id])

  // Cuando llega la URL firmada se carga y se reproduce.
  useEffect(() => {
    const element = previewRef.current
    if (!element || !previewURL) return
    element.load()
    void element.play().catch(() => {
      // El navegador puede bloquear el autoplay; igual quedan los controles.
    })
  }, [previewURL])

  const addCategory = async () => {
    const value = newCategory.trim()
    if (!value || busy) return
    setBusy('category')
    setError(null)
    setNotice(null)
    try {
      await api.createAudioCategory(value)
      setNewCategory('')
      await loadCategories()
      setNotice(`Categoría "${value}" creada.`)
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const renameCategory = async () => {
    if (!editingCategory || busy) return
    const value = editingCategory.nombre.trim()
    if (!value) return
    setBusy('category')
    setError(null)
    setNotice(null)
    try {
      await api.updateAudioCategory(editingCategory.id, value)
      setEditingCategory(null)
      await Promise.all([loadCategories(), loadSounds()])
      setNotice('Categoría actualizada.')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const removeCategory = async (category: AudioCategory) => {
    if (busy) return
    if (!window.confirm(`Eliminar "${category.nombre}"? Los audios quedarán sin categoría.`)) return
    setBusy('category')
    setError(null)
    setNotice(null)
    try {
      await api.deleteAudioCategory(category.id)
      if (categoryID === category.id) setCategoryID('')
      await Promise.all([loadCategories(), loadSounds()])
      setNotice('Categoría eliminada.')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const createSound = async () => {
    if (!file || !name.trim() || busy) return
    setBusy('create')
    setError(null)
    setNotice(null)
    try {
      const format = fileFormat(file)
      const presign = await api.presignUpload(fileMime(file), file.name, 'audio')
      await uploadFileToStorage(presign, file)
      const duration = await readDuration(file)

      const payload: AudioSoundInput = {
        url: presign.public_url,
        nombre: name.trim(),
        descripcion: description.trim() || null,
        formato: format,
        duracion_seg: duration,
        tamano_bytes: file.size,
        categoria_id: categoryID === '' ? null : Number(categoryID),
      }
      await api.createAudioSound(payload)
      setFile(null)
      setName('')
      setDescription('')
      setCategoryID('')
      await loadSounds()
      setNotice('Audio publicado en la biblioteca.')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const changeStatus = async (sound: AudioSound, status: AudioStatus) => {
    if (busy) return
    setBusy(`status-${sound.id}`)
    setError(null)
    setNotice(null)
    try {
      await api.updateAudioSound(sound.id, payloadFor(sound, status))
      await loadSounds()
      setNotice(
        status === 'activo'
          ? sound.estado === 'eliminado'
            ? `"${sound.nombre}" volvió a la biblioteca.`
            : `"${sound.nombre}" ya es visible en la biblioteca.`
          : `"${sound.nombre}" quedó oculto.`,
      )
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const startEdit = (sound: AudioSound) => {
    setEditing(sound)
    setEditName(sound.nombre)
    setEditDescription(sound.descripcion ?? '')
    setEditCategory(sound.categoria_id ?? '')
    setError(null)
    setNotice(null)
  }

  /** Reproduce o pausa la pista sin salir del panel. */
  const togglePreview = (sound: AudioSound) => {
    if (preview?.id === sound.id) {
      const element = previewRef.current
      if (!element) return
      if (element.paused) void element.play().catch(() => {})
      else element.pause()
      return
    }
    setError(null)
    setPreview(sound)
  }

  const saveEdit = async () => {
    if (!editing || !editName.trim() || busy) return
    setBusy('edit')
    setError(null)
    setNotice(null)
    try {
      await api.updateAudioSound(editing.id, {
        ...payloadFor(editing),
        nombre: editName.trim(),
        descripcion: editDescription.trim() || null,
        categoria_id: editCategory === '' ? null : Number(editCategory),
      })
      setEditing(null)
      await loadSounds()
      setNotice('Audio actualizado.')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  const removeSound = async (sound: AudioSound) => {
    if (busy) return
    if (!window.confirm(`Eliminar "${sound.nombre}" de la biblioteca?`)) return
    setBusy(`delete-${sound.id}`)
    setError(null)
    setNotice(null)
    try {
      await api.deleteAudioSound(sound.id)
      if (preview?.id === sound.id) setPreview(null)
      await loadSounds()
      setNotice('Audio eliminado.')
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-8 space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* --------------------------------------------------------- categorías */}
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <h2 className="font-display text-2xl uppercase">Categorías</h2>
        <p className="mt-1 text-sm text-mute">
          Agrupan los audios para filtrarlos en la biblioteca pública.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            className={inputClass}
            placeholder="Nueva categoría…"
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void addCategory()
            }}
          />
          <button
            type="button"
            onClick={() => void addCategory()}
            disabled={!newCategory.trim() || busy === 'category'}
            className="rounded-md bg-brand px-4 py-2.5 font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
          >
            {busy === 'category' ? 'Guardando…' : 'Agregar'}
          </button>
        </div>

        {categories.length === 0 ? (
          <p className="mt-4 rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Todavía no hay categorías.
          </p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2">
            {categories.map((category) =>
              editingCategory?.id === category.id ? (
                <li
                  key={category.id}
                  className="flex items-center gap-2 rounded-md border border-brand/50 bg-ink px-2 py-1"
                >
                  <input
                    autoFocus
                    className="w-36 bg-transparent text-sm font-bold text-paper focus:outline-none"
                    value={editingCategory.nombre}
                    onChange={(event) =>
                      setEditingCategory({ id: category.id, nombre: event.target.value })
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void renameCategory()
                      if (event.key === 'Escape') setEditingCategory(null)
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void renameCategory()}
                    className="text-xs font-bold text-brand"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="text-xs text-mute hover:text-paper"
                  >
                    Cancelar
                  </button>
                </li>
              ) : (
                <li
                  key={category.id}
                  className="flex items-center gap-2 rounded-md border border-line bg-ink px-3 py-1.5 text-sm"
                >
                  <span className="font-bold">{category.nombre}</span>
                  <button
                    type="button"
                    onClick={() => setEditingCategory({ id: category.id, nombre: category.nombre })}
                    className="text-xs text-mute hover:text-brand"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeCategory(category)}
                    className="text-xs text-mute hover:text-red-300"
                  >
                    Eliminar
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      {/* ------------------------------------------------------------- alta */}
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <h2 className="font-display text-2xl uppercase">Subir audio</h2>
        <p className="mt-1 text-sm text-mute">
          El archivo se sube directo a R2. Se aceptan mp3, wav, ogg, m4a, aac, flac, opus y webm.
        </p>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <label className="text-xs font-bold uppercase tracking-wide text-mute">
            Archivo
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.webm"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="mt-1 block w-full cursor-pointer rounded-md border border-line bg-ink px-3 py-2 text-sm text-paper file:mr-3 file:rounded file:border-0 file:bg-brand file:px-3 file:py-1.5 file:font-bold file:text-ink"
            />
          </label>

          <label className="text-xs font-bold uppercase tracking-wide text-mute">
            Nombre
            <input
              className={`${inputClass} mt-1`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Título de la pista"
            />
          </label>

          <label className="text-xs font-bold uppercase tracking-wide text-mute lg:col-span-2">
            Descripción (opcional)
            <textarea
              className={`${inputClass} mt-1 min-h-[80px]`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Un detalle breve de la pista…"
            />
          </label>

          <label className="text-xs font-bold uppercase tracking-wide text-mute">
            Categoría
            <select
              className={`${inputClass} mt-1`}
              value={categoryID}
              onChange={(event) =>
                setCategoryID(event.target.value === '' ? '' : Number(event.target.value))
              }
            >
              <option value="">Sin categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nombre}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void createSound()}
              disabled={!file || !name.trim() || busy === 'create'}
              className="w-full rounded-md bg-brand px-4 py-2.5 font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
            >
              {busy === 'create' ? 'Subiendo…' : 'Subir y publicar'}
            </button>
          </div>
        </div>
      </div>

      {/* ----------------------------------------------------------- listado */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl uppercase">Biblioteca</h2>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
        >
          {loading ? 'Actualizando…' : 'Recargar'}
        </button>
      </div>

      {preview && (
        <div className="rounded-2xl border border-brand/40 bg-panel p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{preview.nombre}</p>
              <p className="truncate text-xs uppercase tracking-wide text-mute">
                {categoryName(preview.categoria_id)}
                {preview.formato ? ` · ${preview.formato}` : ''}
                {' · '}
                {formatDuration(preview.duracion_seg)}
              </p>
            </div>
            {previewURL ? (
              <audio
                ref={previewRef}
                src={previewURL}
                controls
                preload="metadata"
                className="w-full max-w-md"
              >
                Tu navegador no permite reproducir audio.
              </audio>
            ) : (
              <p className="text-xs uppercase tracking-wide text-mute">Preparando la pista…</p>
            )}
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="rounded-md border border-line px-3 py-1.5 text-xs font-bold transition-colors hover:border-brand hover:text-brand sm:shrink-0"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="grid place-items-center rounded-2xl border border-line bg-panel py-16">
          <Spinner label="Cargando biblioteca…" />
        </div>
      )}

      {!loading && sounds.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <p className="font-display text-3xl uppercase">Todavía no hay audios</p>
          <p className="mt-3 text-mute">Subí el primero con el formulario de arriba.</p>
        </div>
      )}

      {!loading && sounds.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleSounds.map((sound) => {
            const isEditing = editing?.id === sound.id
            return (
              <article
                key={sound.id}
                className="flex h-full flex-col rounded-xl border border-line bg-panel p-4"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid gap-3">
                      <label className="text-xs font-bold uppercase tracking-wide text-mute">
                        Nombre
                        <input
                          className={`${inputClass} mt-1`}
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                        />
                      </label>
                      <label className="text-xs font-bold uppercase tracking-wide text-mute">
                        Categoría
                        <select
                          className={`${inputClass} mt-1`}
                          value={editCategory}
                          onChange={(event) =>
                            setEditCategory(
                              event.target.value === '' ? '' : Number(event.target.value),
                            )
                          }
                        >
                          <option value="">Sin categoría</option>
                          {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-mute">
                      Descripción
                      <textarea
                        className={`${inputClass} mt-1 min-h-[70px]`}
                        value={editDescription}
                        onChange={(event) => setEditDescription(event.target.value)}
                      />
                    </label>
                    <p className="break-all text-xs text-mute">Archivo: {sound.url}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        disabled={!editName.trim() || busy === 'edit'}
                        className="rounded-md bg-brand px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
                      >
                        {busy === 'edit' ? 'Guardando…' : 'Guardar cambios'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-bold">{sound.nombre}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            sound.estado === 'activo'
                              ? 'border-brand/40 bg-brand/10 text-brand'
                              : 'border-line bg-ink text-mute'
                          }`}
                        >
                          {STATUS_LABELS[sound.estado]}
                        </span>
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
                        {sound.reproducciones} reproducciones · {sound.salidas} compartidos
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        onClick={() => togglePreview(sound)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                          preview?.id === sound.id
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-line hover:border-brand hover:text-brand'
                        }`}
                      >
                        {preview?.id === sound.id ? 'Pausar' : 'Reproducir'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(sound)}
                        className="rounded-md border border-line px-3 py-1.5 text-xs font-bold transition-colors hover:border-brand hover:text-brand"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void changeStatus(sound, sound.estado === 'activo' ? 'inactivo' : 'activo')}
                        disabled={busy === `status-${sound.id}`}
                        className="rounded-md border border-line px-3 py-1.5 text-xs font-bold transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
                      >
                        {sound.estado === 'activo'
                          ? 'Ocultar'
                          : sound.estado === 'eliminado'
                            ? 'Restaurar'
                            : 'Publicar'}
                      </button>
                      {sound.estado !== 'eliminado' && (
                        <button
                          type="button"
                          onClick={() => void removeSound(sound)}
                          disabled={busy === `delete-${sound.id}`}
                          className="rounded-md border border-line px-3 py-1.5 text-xs font-bold transition-colors hover:border-red-400 hover:text-red-300 disabled:opacity-60"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {!loading && sounds.length > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(0, current - 1))}
            disabled={currentPage === 0}
            className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="min-w-24 text-center text-sm font-bold uppercase tracking-wide text-mute">
            Página {currentPage + 1} de {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
            disabled={currentPage >= pageCount - 1}
            className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}
    </div>
  )
}
