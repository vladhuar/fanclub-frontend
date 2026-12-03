import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { formatPostDate, pluralize } from '../lib/format'
import { useWall, WALL_PAGE_SIZE } from '../lib/wallQuery'
import type { WallSignature } from '../types'
import { Avatar } from './Avatar'
import { Lightbox } from './Lightbox'
import { MediaGallery } from './MediaGallery'
import { WallSignatureModal } from './WallSignatureModal'
import { Alert, Spinner } from './ui'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'No pudimos completar la acción.'
}

function wasEdited(signature: WallSignature): boolean {
  const created = new Date(signature.created_at).getTime()
  const updated = new Date(signature.updated_at).getTime()
  return Number.isFinite(created) && Number.isFinite(updated) && updated - created > 1000
}

/**
 * Muro/slam de un miembro: lista paginada de firmas. Tanto firmar como editar
 * se abren en el mismo modal; el dueño y los moderadores ven las firmas ocultas.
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
  const [editing, setEditing] = useState<WallSignature | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)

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

  const closeModal = () => {
    setComposerOpen(false)
    setEditing(null)
  }

  const handleSaved = async (saved: WallSignature) => {
    closeModal()
    await refresh()
    scrollToSignature(saved.id)
  }

  const startEdit = (signature: WallSignature) => {
    setConfirmDeleteId(null)
    setError(null)
    setEditing(signature)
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
      if (editing?.id === signature.id) setEditing(null)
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
                className="break-words font-bold leading-tight transition-colors hover:text-brand"
              >
                {signature.author.name}
              </Link>
              <p className="break-all text-xs text-mute">@{signature.author.username}</p>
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

            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-paper/90">
              {signature.body}
            </p>

            {signature.favorite_song && (
              <p className="mt-2 break-words text-sm text-mute">♪ {signature.favorite_song}</p>
            )}

            <MediaGallery media={signature.media} onOpen={setLightbox} compact />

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
                    onClick={() => setConfirmDeleteId(signature.id)}
                    className="text-mute transition-colors hover:text-red-300"
                  >
                    Eliminar
                  </button>
                ))}
            </div>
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
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Slam</p>
            <h2
              id={`wall-heading-${username}`}
              className="mt-1 break-words font-display text-4xl uppercase leading-none"
            >
              {title ?? `Slam de @${username}`}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-mute">
              {description ??
                'Deja tu firma en este muro. Puedes editar o eliminar la tuya cuando quieras.'}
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
              ? 'Este es tu muro: puedes ocultar o eliminar las firmas que recibas. Las ocultas solo las ves tú y los administradores.'
              : 'Estás moderando este muro: puedes ocultar o eliminar firmas.'}
          </Alert>
        )}

        {!loading && !user && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            <Link
              to="/login"
              state={{ from: `${location.pathname}${location.hash}` }}
              className="font-bold text-brand hover:text-white"
            >
              Inicia sesión
            </Link>{' '}
            para firmar este muro.
          </p>
        )}

        {!loading && user && isOwner && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Este espacio es tuyo: las firmas que dejen otros miembros aparecen aquí.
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
            Este muro solo recibe firmas de invitados. Pídele al dueño que te agregue.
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
              : 'Cuando alguien firme, aparecerá aquí.'}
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

      {(composerOpen || editing) && (
        <WallSignatureModal
          key={editing?.id ?? 'nueva'}
          username={username}
          ownerName={owner?.name ?? username}
          signature={editing ?? undefined}
          onClose={closeModal}
          onSaved={(saved) => void handleSaved(saved)}
        />
      )}

      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  )
}
