import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../config'
import { api, uploadFileToStorage } from '../lib/api'
import { formatPostDate, pluralize } from '../lib/format'
import { compressImage } from '../lib/imageCompress'
import { parseYouTubeVideoId } from '../lib/youtube'
import { useWall, WALL_PAGE_SIZE } from '../lib/wallQuery'
import type { MediaInput, PostMedia, WallSignature } from '../types'
import { Avatar } from './Avatar'
import { Lightbox } from './Lightbox'
import { MediaGallery } from './MediaGallery'
import { WallSignatureModal } from './WallSignatureModal'
import { Alert, FieldLabel, Spinner, inputClass } from './ui'

const MAX_BODY = 500
const MAX_SONG = 120

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'No pudimos completar la acción.'
}

function wasEdited(signature: WallSignature): boolean {
  const created = new Date(signature.created_at).getTime()
  const updated = new Date(signature.updated_at).getTime()
  return Number.isFinite(created) && Number.isFinite(updated) && updated - created > 1000
}

function toMediaInput(item: PostMedia): MediaInput {
  return { kind: item.kind, url: item.url }
}

/**
 * Muro/slam de un miembro: lista paginada de firmas. El formulario para firmar
 * se abre en un modal; el dueño y los moderadores ven las firmas ocultas.
 */
export function WallSection({
  username,
  title,
  description,
}: {
  username: string
  title?: string
  description?: string
}) {
  const { user, ready } = useAuth()
  const queryClient = useQueryClient()
  const location = useLocation()

  const wall = useWall({ username, userId: user?.id, enabled: ready })
  const signatures = wall.data?.pages.flatMap((page) => page.signatures ?? []) ?? []
  const owner = wall.data?.pages[0]?.owner
  const total = wall.data?.pages[0]?.total ?? 0
  const canManage = wall.data?.pages[0]?.can_manage ?? false
  const canSign = wall.data?.pages[0]?.can_sign ?? false
  const signedByMe = wall.data?.pages[0]?.signed_by_me ?? false
  const signMode = wall.data?.pages[0]?.sign_mode ?? 'everyone'
  const isOwner = Boolean(user && owner && user.id === owner.id)
  const ownSignature = signatures.find((signature) => signature.author.id === user?.id)

  const [composerOpen, setComposerOpen] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<number | null>(null)
  const [editBody, setEditBody] = useState('')
  const [editSong, setEditSong] = useState('')
  const [editMedia, setEditMedia] = useState<PostMedia[]>([])
  const [editVideoUrl, setEditVideoUrl] = useState('')
  const [editImage, setEditImage] = useState<{ file: File; previewUrl: string } | null>(null)
  const [editTouched, setEditTouched] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [hidingId, setHidingId] = useState<number | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)

  const editFileRef = useRef<HTMLInputElement>(null)
  const editPreviewRef = useRef<string | null>(null)
  editPreviewRef.current = editImage?.previewUrl ?? null

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['wall', username] })

  const scrollToSignature = (id: number) => {
    const element = document.getElementById(`firma-${id}`)
    if (!element) return
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(id)
  }

  // Llega desde una notificación o un enlace con #firma-{id}.
  useEffect(() => {
    const hash = location.hash
    if (!hash.startsWith('#firma-')) return
    const id = Number(hash.slice('#firma-'.length))
    if (!Number.isFinite(id)) return
    const element = document.getElementById(`firma-${id}`)
    if (!element) return
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(id)
  }, [location.hash, signatures.length])

  // El resaltado del ancla se apaga solo.
  useEffect(() => {
    if (highlightId === null) return
    const timer = window.setTimeout(() => setHighlightId(null), 6000)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  // Libera la preview de edición al desmontar.
  useEffect(() => {
    return () => {
      if (editPreviewRef.current) URL.revokeObjectURL(editPreviewRef.current)
    }
  }, [])

  const handleCreated = async (created: WallSignature) => {
    setComposerOpen(false)
    await refresh()
    scrollToSignature(created.id)
  }

  const clearEditImage = () => {
    setEditImage((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl)
      return null
    })
    if (editFileRef.current) editFileRef.current.value = ''
    setEditTouched(true)
  }

  const handleEditFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Solo se aceptan imágenes JPG, PNG o WebP.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('La imagen debe pesar como máximo 10 MB.')
      return
    }

    setError(null)
    const optimized = await compressImage(file)
    const previewUrl = URL.createObjectURL(optimized)
    setEditImage((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl)
      return { file: optimized, previewUrl }
    })
    // La imagen nueva reemplaza a la anterior; el backend solo admite una.
    setEditMedia((current) => current.filter((item) => item.kind !== 'image'))
    setEditTouched(true)
  }

  const startEdit = (signature: WallSignature) => {
    if (editImage) URL.revokeObjectURL(editImage.previewUrl)
    setEditingId(signature.id)
    setEditBody(signature.body)
    setEditSong(signature.favorite_song ?? '')
    setEditMedia(signature.media ?? [])
    const video = (signature.media ?? []).find((item) => item.kind === 'video')
    setEditVideoUrl(video?.url ?? '')
    setEditImage(null)
    setEditTouched(false)
    setConfirmDeleteId(null)
    setError(null)
  }

  const cancelEdit = () => {
    if (editImage) URL.revokeObjectURL(editImage.previewUrl)
    setEditImage(null)
    setEditingId(null)
    setEditBody('')
    setEditSong('')
    setEditMedia([])
    setEditVideoUrl('')
    setEditTouched(false)
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>, signature: WallSignature) => {
    event.preventDefault()
    const body = editBody.trim()
    if (!body || savingEdit) return

    const cleanVideo = editVideoUrl.trim()
    if (cleanVideo && !parseYouTubeVideoId(cleanVideo)) {
      setError('El video debe ser un enlace válido de YouTube.')
      return
    }

    setSavingEdit(true)
    setError(null)
    try {
      // Solo se envía media si el usuario la modificó; de lo contrario el
      // backend conserva la existente.
      let media: MediaInput[] | undefined
      if (editTouched) {
        const images = editMedia.filter((item) => item.kind === 'image')
        media = images.map(toMediaInput)

        if (editImage) {
          const presign = await api.presignUpload(editImage.file.type, editImage.file.name, 'wall')
          await uploadFileToStorage(presign, editImage.file)
          media.push({ kind: 'image', url: presign.public_url })
        }

        if (cleanVideo) {
          media.push({ kind: 'video', url: cleanVideo })
        }
      }

      await api.updateWallSignature(signature.id, {
        body,
        favorite_song: editSong.trim(),
        ...(media ? { media } : {}),
      })
      await refresh()
      cancelEdit()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setSavingEdit(false)
    }
  }

  const toggleHidden = async (signature: WallSignature) => {
    if (hidingId !== null) return
    setHidingId(signature.id)
    setError(null)
    try {
      await api.setWallSignatureHidden(signature.id, !signature.hidden)
      await refresh()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setHidingId(null)
    }
  }

  const removeSignature = async (signature: WallSignature) => {
    if (deletingId !== null) return
    setDeletingId(signature.id)
    setError(null)
    try {
      await api.deleteWallSignature(signature.id)
      await refresh()
      setConfirmDeleteId(null)
      if (editingId === signature.id) cancelEdit()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setDeletingId(null)
    }
  }

  const renderSignature = (signature: WallSignature) => {
    const own = user?.id === signature.author.id
    const canEdit = own
    const canDelete = own || canManage
    const canHide = canManage && !own
    const editing = editingId === signature.id
    const confirming = confirmDeleteId === signature.id
    const deleting = deletingId === signature.id
    const hiding = hidingId === signature.id

    const editImageItem = editMedia.find((item) => item.kind === 'image')
    const previewSrc = editImage?.previewUrl ?? editImageItem?.url ?? null

    return (
      <article
        key={signature.id}
        id={`firma-${signature.id}`}
        className={`rounded-2xl border bg-panel p-5 transition-colors ${
          signature.hidden ? 'border-dashed border-line/80' : 'border-line'
        } ${highlightId === signature.id ? 'border-brand ring-2 ring-brand/30' : ''}`}
      >
        <div className="flex items-start gap-3">
          <Avatar name={signature.author.name} src={signature.author.avatar_url} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <Link
                to={`/u/${signature.author.username}`}
                className="font-bold leading-tight transition-colors hover:text-brand"
              >
                {signature.author.name}
              </Link>
              <p className="text-xs text-mute">@{signature.author.username}</p>
              <time dateTime={signature.created_at} className="text-xs text-mute">
                {formatPostDate(signature.created_at)}
              </time>
              {wasEdited(signature) && <span className="text-xs text-mute">· editada</span>}
              {signature.hidden && (
                <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-mute">
                  Oculta
                </span>
              )}
            </div>

            {editing ? (
              <form onSubmit={(event) => saveEdit(event, signature)} className="mt-3">
                <label htmlFor={`wall-edit-body-${signature.id}`} className="sr-only">
                  Editar firma
                </label>
                <textarea
                  id={`wall-edit-body-${signature.id}`}
                  rows={3}
                  maxLength={MAX_BODY}
                  className={`${inputClass} min-h-[90px] resize-y text-sm`}
                  value={editBody}
                  onChange={(event) => setEditBody(event.target.value)}
                  required
                />
                <label htmlFor={`wall-edit-song-${signature.id}`} className="sr-only">
                  Canción de la firma
                </label>
                <input
                  id={`wall-edit-song-${signature.id}`}
                  type="text"
                  maxLength={MAX_SONG}
                  className={`${inputClass} mt-2 text-sm`}
                  placeholder="Canción (opcional)"
                  value={editSong}
                  onChange={(event) => setEditSong(event.target.value)}
                />

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor={`wall-edit-file-${signature.id}`} optional>
                      Imagen
                    </FieldLabel>
                    {previewSrc ? (
                      <div className="rounded-lg border border-line bg-ink p-2">
                        <img
                          src={previewSrc}
                          alt="Imagen de la firma"
                          className="h-24 w-full rounded object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editImage) {
                              clearEditImage()
                            } else {
                              setEditMedia((current) =>
                                current.filter((item) => item.kind !== 'image'),
                              )
                              setEditTouched(true)
                            }
                          }}
                          className="mt-2 text-xs font-bold text-mute transition-colors hover:text-red-300"
                        >
                          Quitar imagen
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => editFileRef.current?.click()}
                        className="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-line text-xs font-bold text-mute transition-colors hover:border-brand hover:text-brand"
                      >
                        + Agregar imagen
                      </button>
                    )}
                    <input
                      ref={editFileRef}
                      id={`wall-edit-file-${signature.id}`}
                      type="file"
                      accept={ALLOWED_IMAGE_TYPES.join(',')}
                      onChange={(event) => void handleEditFile(event)}
                      className="sr-only"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`wall-edit-video-${signature.id}`}
                      className="text-xs font-bold uppercase tracking-wide text-mute"
                    >
                      Video de YouTube
                    </label>
                    <input
                      id={`wall-edit-video-${signature.id}`}
                      type="url"
                      className={`${inputClass} mt-1 text-sm`}
                      placeholder="https://youtube.com/watch?v=…"
                      value={editVideoUrl}
                      onChange={(event) => {
                        setEditVideoUrl(event.target.value)
                        setEditTouched(true)
                      }}
                    />
                    {editVideoUrl.trim() && !parseYouTubeVideoId(editVideoUrl) && (
                      <p className="mt-1 text-[11px] text-red-300">Enlace de YouTube inválido.</p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingEdit || !editBody.trim()}
                    className="rounded-md bg-brand px-3 py-1.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
                  >
                    {savingEdit ? 'Guardando…' : 'Guardar'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-md border border-line px-3 py-1.5 text-sm font-bold hover:border-brand"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-paper/90">
                {signature.body}
              </p>
            )}

            {!editing && signature.favorite_song && (
              <p className="mt-2 text-sm text-mute">♪ {signature.favorite_song}</p>
            )}

            {!editing && (
              <MediaGallery media={signature.media} onOpen={setLightbox} compact />
            )}

            {!editing && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => startEdit(signature)}
                    className="text-mute transition-colors hover:text-brand"
                  >
                    Editar
                  </button>
                )}
                {canHide && (
                  <button
                    type="button"
                    onClick={() => void toggleHidden(signature)}
                    disabled={hiding}
                    className="text-mute transition-colors hover:text-brand disabled:opacity-60"
                  >
                    {hiding ? 'Guardando…' : signature.hidden ? 'Mostrar' : 'Ocultar'}
                  </button>
                )}
                {canDelete &&
                  (confirming ? (
                    <span className="flex items-center gap-3">
                      <span className="text-mute">¿Eliminar?</span>
                      <button
                        type="button"
                        onClick={() => void removeSignature(signature)}
                        disabled={deleting}
                        className="text-red-300 transition-colors hover:text-red-200 disabled:opacity-60"
                      >
                        {deleting ? 'Eliminando…' : 'Sí'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-mute transition-colors hover:text-paper"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(signature.id)
                        if (editing) cancelEdit()
                      }}
                      className="text-mute transition-colors hover:text-red-300"
                    >
                      Eliminar
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </article>
    )
  }

  const loading = !ready || wall.isPending
  const errorMessage =
    wall.error instanceof Error
      ? wall.error.message
      : wall.error
        ? 'No pudimos cargar el muro.'
        : null

  const pageCount = Math.max(1, Math.ceil(total / WALL_PAGE_SIZE))
  const loadedPages = wall.data?.pages.length ?? 1
  const progress = total > 0 ? Math.min(100, (signatures.length / total) * 100) : 0

  return (
    <section aria-labelledby={`wall-heading-${username}`}>
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Slam</p>
            <h2
              id={`wall-heading-${username}`}
              className="mt-1 font-display text-4xl uppercase leading-none"
            >
              {title ?? `Slam de @${username}`}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-mute">
              {description ??
                'Dejá tu firma en este muro. Podés editar o borrar la tuya cuando quieras.'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            {!loading && (
              <span className="font-mono text-sm text-mute">
                {total} {pluralize(total, 'firma', 'firmas')}
              </span>
            )}
            {!loading && user && !isOwner && !signedByMe && canSign && (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white"
              >
                Firmar el muro
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {canManage && (
          <Alert tone="info">
            {isOwner
              ? 'Este es tu muro: podés ocultar o eliminar las firmas que recibas. Las ocultas solo las ves vos y los administradores.'
              : 'Estás moderando este muro: podés ocultar o eliminar firmas.'}
          </Alert>
        )}

        {!loading && !user && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            <Link
              to="/login"
              state={{ from: `${location.pathname}${location.hash}` }}
              className="font-bold text-brand hover:text-white"
            >
              Iniciá sesión
            </Link>{' '}
            para firmar este muro.
          </p>
        )}

        {!loading && user && isOwner && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Este espacio es tuyo: las firmas que dejen otros miembros aparecen acá.
          </p>
        )}

        {!loading && user && !isOwner && signedByMe && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            Ya firmaste este muro.
            {ownSignature && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => scrollToSignature(ownSignature.id)}
                  className="font-bold text-brand hover:text-white"
                >
                  Ver mi firma
                </button>
              </>
            )}
          </p>
        )}

        {!loading && user && !isOwner && !signedByMe && signMode === 'closed' && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            El dueño cerró este muro a nuevas firmas.
          </p>
        )}

        {!loading && user && !isOwner && !signedByMe && signMode === 'invited' && !canSign && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Este muro solo recibe firmas de invitados. Pedile al dueño que te agregue.
          </p>
        )}

        {!loading && user && !isOwner && !signedByMe && signMode === 'invited' && canSign && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            El dueño te invitó a firmar este muro.
          </p>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {loading ? (
          <Spinner label="Cargando el muro…" />
        ) : errorMessage && signatures.length === 0 ? (
          <div className="space-y-4">
            <Alert tone="error">{errorMessage}</Alert>
            <button
              type="button"
              onClick={() => void wall.refetch()}
              className="rounded-md border border-line px-5 py-2.5 font-bold hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        ) : signatures.length === 0 ? (
          <p className="rounded-md border border-dashed border-line px-4 py-8 text-center text-sm text-mute">
            Todavía nadie firmó este muro.{' '}
            {user && !isOwner && canSign
              ? 'Sé la primera persona en dejar una firma.'
              : 'Cuando alguien firme, va a aparecer acá.'}
          </p>
        ) : (
          <div className="space-y-4">{signatures.map(renderSignature)}</div>
        )}

        {!loading && errorMessage && signatures.length > 0 && (
          <Alert tone="error">{errorMessage}</Alert>
        )}

        {!loading && total > 0 && (
          <div className="rounded-2xl border border-line bg-panel px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mute">
              <span>
                Mostrando {signatures.length} de {total}{' '}
                {pluralize(total, 'firma', 'firmas')}
              </span>
              <span className="font-mono">
                Página {loadedPages} de {pageCount}
              </span>
            </div>
            <div
              className="mt-2 h-1 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progreso de firmas cargadas"
            >
              <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-3 flex justify-center">
              {wall.hasNextPage ? (
                <button
                  type="button"
                  onClick={() => void wall.fetchNextPage()}
                  disabled={wall.isFetchingNextPage}
                  className="rounded-md border border-line px-5 py-2.5 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60"
                >
                  {wall.isFetchingNextPage
                    ? 'Cargando…'
                    : `Ver ${Math.min(WALL_PAGE_SIZE, total - signatures.length)} más`}
                </button>
              ) : (
                <span className="text-xs text-mute">Fin del muro</span>
              )}
            </div>
          </div>
        )}
      </div>

      {composerOpen && (
        <WallSignatureModal
          username={username}
          ownerName={owner?.name ?? username}
          onClose={() => setComposerOpen(false)}
          onCreated={(created) => void handleCreated(created)}
        />
      )}

      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  )
}
