import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { formatPostDate, pluralize } from '../lib/format'
import { useWall } from '../lib/wallQuery'
import type { WallSignature } from '../types'
import { Avatar } from './Avatar'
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

/**
 * Muro/slam de un miembro: lista de firmas y formulario para dejar la propia.
 * El dueño del muro y los moderadores ven las firmas ocultas y sus controles.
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
  const signedByMe = wall.data?.pages[0]?.signed_by_me ?? false
  const isOwner = Boolean(user && owner && user.id === owner.id)
  const ownSignature = signatures.find((signature) => signature.author.id === user?.id)

  const [composer, setComposer] = useState('')
  const [song, setSong] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [editingId, setEditingId] = useState<number | null>(null)
  const [editBody, setEditBody] = useState('')
  const [editSong, setEditSong] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [hidingId, setHidingId] = useState<number | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)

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

  const submitSignature = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = composer.trim()
    if (!body || submitting) return

    setSubmitting(true)
    setError(null)
    try {
      const created = await api.createWallSignature(username, {
        body,
        favorite_song: song.trim(),
      })
      setComposer('')
      setSong('')
      await refresh()
      scrollToSignature(created.id)
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (signature: WallSignature) => {
    setEditingId(signature.id)
    setEditBody(signature.body)
    setEditSong(signature.favorite_song ?? '')
    setConfirmDeleteId(null)
    setError(null)
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>, signature: WallSignature) => {
    event.preventDefault()
    const body = editBody.trim()
    if (!body || savingEdit) return

    setSavingEdit(true)
    setError(null)
    try {
      await api.updateWallSignature(signature.id, {
        body,
        favorite_song: editSong.trim(),
      })
      await refresh()
      setEditingId(null)
      setEditBody('')
      setEditSong('')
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
      if (editingId === signature.id) setEditingId(null)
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
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingEdit || !editBody.trim()}
                    className="rounded-md bg-brand px-3 py-1.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
                  >
                    {savingEdit ? 'Guardando…' : 'Guardar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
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
                        setEditingId(null)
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
          {!loading && (
            <span className="font-mono text-sm text-mute">
              {total} {pluralize(total, 'firma', 'firmas')}
            </span>
          )}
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

        {!loading && user && !isOwner && !signedByMe && (
          <form
            onSubmit={submitSignature}
            className="rounded-2xl border border-line bg-panel p-5"
          >
            <FieldLabel htmlFor={`wall-body-${username}`}>Tu firma *</FieldLabel>
            <textarea
              id={`wall-body-${username}`}
              rows={3}
              maxLength={MAX_BODY}
              className={`${inputClass} min-h-[100px] resize-y text-sm`}
              placeholder="¿Qué le querés decir?"
              value={composer}
              onChange={(event) => setComposer(event.target.value)}
              required
            />
            <div className="mt-4">
              <FieldLabel htmlFor={`wall-song-${username}`} optional>
                Canción que te recuerda a {owner?.name ?? username}
              </FieldLabel>
              <input
                id={`wall-song-${username}`}
                type="text"
                maxLength={MAX_SONG}
                className={inputClass}
                placeholder="Artista — Canción"
                value={song}
                onChange={(event) => setSong(event.target.value)}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-xs text-mute">
                {composer.length}/{MAX_BODY}
              </span>
              <button
                type="submit"
                disabled={submitting || !composer.trim()}
                className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
              >
                {submitting ? 'Firmando…' : 'Firmar'}
              </button>
            </div>
          </form>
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
            {user && !isOwner
              ? 'Sé la primera persona en dejar una firma.'
              : 'Cuando alguien firme, va a aparecer acá.'}
          </p>
        ) : (
          <div className="space-y-4">{signatures.map(renderSignature)}</div>
        )}

        {!loading && errorMessage && signatures.length > 0 && (
          <Alert tone="error">{errorMessage}</Alert>
        )}

        {!loading && wall.hasNextPage && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void wall.fetchNextPage()}
              disabled={wall.isFetchingNextPage}
              className="rounded-md border border-line px-5 py-2.5 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60"
            >
              {wall.isFetchingNextPage ? 'Cargando…' : 'Ver más firmas'}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
