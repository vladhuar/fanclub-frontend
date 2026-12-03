import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { useWall } from '../lib/wallQuery'
import type { WallSignature } from '../types'
import { WallBookModal } from './WallBookModal'
import { WallSignatureModal } from './WallSignatureModal'
import { Alert, Spinner } from './ui'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'No pudimos completar la acción.'
}

/**
 * Libro de huellas de un miembro: lista paginada de firmas. Tanto firmar como editar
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
  const [bookOpen, setBookOpen] = useState(false)
  const [bookFocusId, setBookFocusId] = useState<number | null>(null)

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [hidingId, setHidingId] = useState<number | null>(null)

  const [error, setError] = useState<string | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['wall', username] })

  const openBookAt = (id: number | null) => {
    setBookFocusId(id)
    setBookOpen(true)
  }

  const closeBook = () => {
    setBookOpen(false)
    setBookFocusId(null)
  }

  // Llega desde una notificación o un enlace con #firma-{id}.
  useEffect(() => {
    const hash = location.hash
    if (!hash.startsWith('#firma-')) return
    const id = Number(hash.slice('#firma-'.length))
    if (!Number.isFinite(id)) return
    openBookAt(id)
  }, [location.hash, signatures.length])

  const closeModal = () => {
    setComposerOpen(false)
    setEditing(null)
  }

  const handleSaved = async (saved: WallSignature) => {
    closeModal()
    await refresh()
    openBookAt(saved.id)
  }

  const startEdit = (signature: WallSignature) => {
    setConfirmDeleteId(null)
    setError(null)
    setEditing(signature)
    setBookOpen(false)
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

  const loading = !ready || wall.isPending
  const errorMessage =
    wall.error instanceof Error
      ? wall.error.message
      : wall.error
        ? 'No pudimos cargar el libro.'
        : null

  return (
    <section aria-labelledby={`wall-heading-${username}`}>
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Libro de huellas</p>
            <h2
              id={`wall-heading-${username}`}
              className="mt-1 break-words font-display text-4xl uppercase leading-none"
            >
              {title ?? `Libro de huellas de @${username}`}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-mute">
              {description ??
                'Deja tu firma en este libro. Puedes editar o eliminar la tuya cuando quieras.'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            {!loading && (
              <span className="font-mono text-sm text-mute">
                {total} {total === 1 ? 'firma' : 'firmas'}
              </span>
            )}
            {!loading && user && !isOwner && !signedByMe && canSign && (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white"
              >
                Firmar el libro
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {canManage && (
          <Alert tone="info">
            {isOwner
              ? 'Este es tu libro: puedes ocultar o eliminar las firmas que recibas. Las ocultas solo las ves tú y los administradores.'
              : 'Estás moderando este libro: puedes ocultar o eliminar firmas.'}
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
            para firmar este libro.
          </p>
        )}

        {!loading && user && isOwner && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Este espacio es tuyo: las firmas que dejen otros miembros aparecen aquí.
          </p>
        )}

        {!loading && user && !isOwner && signedByMe && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            Ya firmaste este libro.
            {ownSignature && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => openBookAt(ownSignature.id)}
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
            El dueño cerró este libro a nuevas firmas.
          </p>
        )}

        {!loading && user && !isOwner && !signedByMe && signMode === 'invited' && !canSign && (
          <p className="rounded-md border border-dashed border-line px-4 py-3 text-sm text-mute">
            Este libro solo recibe firmas de invitados. Pídele al dueño que te agregue.
          </p>
        )}

        {!loading && user && !isOwner && !signedByMe && signMode === 'invited' && canSign && (
          <p className="rounded-md border border-line bg-panel px-4 py-3 text-sm text-mute">
            El dueño te invitó a firmar este libro.
          </p>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {loading ? (
          <Spinner label="Cargando el libro…" />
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
            Todavía nadie firmó este libro.{' '}
            {user && !isOwner && canSign
              ? 'Sé la primera persona en dejar una firma.'
              : 'Cuando alguien firme, aparecerá aquí.'}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => openBookAt(null)}
            className="w-full rounded-2xl border border-line bg-panel px-5 py-4 text-left transition-colors hover:border-brand sm:px-6"
          >
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-brand">Libro de huellas</span>
            <span className="mt-1 block font-display text-2xl uppercase leading-none">Abrir el libro</span>
            <span className="mt-2 block text-sm text-mute">
              Las firmas que la comunidad deja sobre este perfil, desde la más reciente.
            </span>
          </button>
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

      {bookOpen && (
        <WallBookModal
          key={bookFocusId ?? 'latest'}
          username={username}
          ownerName={owner?.name ?? username}
          signatures={signatures}
          focusId={bookFocusId}
          onClose={closeBook}
          viewerId={user?.id}
          canManage={canManage}
          hasMore={Boolean(wall.hasNextPage)}
          loadingMore={Boolean(wall.isFetchingNextPage)}
          onLoadMore={() => void wall.fetchNextPage()}
          onEdit={(signature) => startEdit(signature)}
          onHide={toggleHidden}
          onDelete={removeSignature}
        />
      )}
    </section>
  )
}
