import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Avatar } from './Avatar'
import { Lightbox } from './Lightbox'
import { LinkifiedText } from './LinkifiedText'
import { MediaGallery } from './MediaGallery'
import { formatPostDate } from '../lib/format'
import type { WallSignature } from '../types'

interface WallBookModalProps {
  username: string
  ownerName: string
  signatures: WallSignature[]
  focusId?: number | null
  onClose: () => void
  viewerId?: string
  canManage?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onEdit?: (signature: WallSignature) => void
  onHide?: (signature: WallSignature) => void
  onDelete?: (signature: WallSignature) => void
}

function wasEdited(signature: WallSignature): boolean {
  const created = new Date(signature.created_at).getTime()
  const updated = new Date(signature.updated_at).getTime()
  return Number.isFinite(created) && Number.isFinite(updated) && updated - created > 1000
}

function initialIndex(signatures: WallSignature[], focusId?: number | null): number {
  if (focusId != null) {
    const found = signatures.findIndex((signature) => signature.id === focusId)
    if (found >= 0) return found
  }
  // El listado viene ordenado del más reciente al más viejo: la última firma es la primera.
  return 0
}

/**
 * Modal de solo lectura del libro de huellas: recorre las firmas de un miembro
 * con flechas, arranca en la última firma (o en la que llega por deep link o aviso)
 * y muestra el texto, la canción, las fotos y el video de cada una.
 */
export function WallBookModal({
  username,
  ownerName,
  signatures,
  focusId,
  onClose,
  viewerId,
  canManage,
  hasMore,
  loadingMore,
  onLoadMore,
  onEdit,
  onHide,
  onDelete,
}: WallBookModalProps) {
  const list = signatures ?? []
  const [index, setIndex] = useState(() => initialIndex(list, focusId))
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    setIndex(initialIndex(list, focusId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId])

  const maxIndex = Math.max(0, list.length - 1)
  const currentIndex = Math.min(Math.max(index, 0), maxIndex)
  const current = list[currentIndex] ?? null

  const isOwn = Boolean(current && viewerId && viewerId === current.author.id)
  const canEdit = isOwn
  const canDelete = canManage || isOwn
  const canHide = canManage && !isOwn
  const canLoadMore = Boolean(hasMore) && currentIndex >= maxIndex

  const goNext = () => setIndex((current) => Math.min(current + 1, maxIndex))
  const goPrev = () => setIndex((current) => Math.max(current - 1, 0))

  const handleDelete = async () => {
    if (!current || !onDelete) return
    setConfirmingDeleteId(null)
    setDeletingId(current.id)
    try {
      await onDelete(current)
    } finally {
      setDeletingId(null)
    }
  }

  // Cierra con Escape y bloquea el scroll del fondo mientras está abierto.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  if (list.length === 0) {
    return null
  }

  return createPortal(
    <div
      role="presentation"
      onClick={() => {
        if (!deletingId) onClose()
      }}
      className="fixed inset-0 z-[120] flex items-end justify-center bg-ink/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wall-book-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-line bg-panel shadow-2xl sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-0 sm:p-6 sm:pb-0">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Libro de huellas</p>
            <h2 id="wall-book-title" className="mt-1 font-display text-3xl uppercase leading-none">
              {current ? `Firma de ${current.author.name}` : 'El libro de huellas'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-xl leading-none transition-colors hover:border-brand hover:text-brand"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {current && (
            <article className="rounded-2xl border border-line bg-ink p-5">
              <div className="flex items-start gap-3">
                <Avatar name={current.author.name} src={current.author.avatar_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="break-words font-bold leading-tight text-paper">{current.author.name}</p>
                    <p className="break-all text-xs text-mute">@{current.author.username}</p>
                    <time dateTime={current.created_at} className="text-xs text-mute">
                      {formatPostDate(current.created_at)}
                    </time>
                    {wasEdited(current) && <span className="text-xs text-mute">· editada</span>}
                    {current.hidden && (
                      <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-mute">
                        Oculta
                      </span>
                    )}
                  </div>

                  <LinkifiedText
                    text={current.body}
                    className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-paper/90"
                  />

                  {current.favorite_song && (
                    <p className="mt-2 break-words text-sm text-mute">♪ {current.favorite_song}</p>
                  )}

                  <MediaGallery media={current.media} onOpen={setLightbox} />

                  {(canEdit || canHide || canDelete) && current && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit?.(current)}
                          className="text-mute transition-colors hover:text-brand"
                        >
                          Editar
                        </button>
                      )}
                      {canHide && (
                        <button
                          type="button"
                          onClick={() => onHide?.(current)}
                          className="text-mute transition-colors hover:text-brand"
                        >
                          {current.hidden ? 'Mostrar' : 'Ocultar'}
                        </button>
                      )}
                      {canDelete &&
                        (confirmingDeleteId === current.id ? (
                          <span className="flex items-center gap-3">
                            <span className="text-mute">¿Eliminar?</span>
                            <button
                              type="button"
                              onClick={() => void handleDelete()}
                              disabled={deletingId !== null}
                              className="text-red-300 transition-colors hover:text-red-200 disabled:opacity-60"
                            >
                              {deletingId === current.id ? 'Eliminando…' : 'Sí'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingDeleteId(null)}
                              className="text-mute transition-colors hover:text-paper"
                            >
                              No
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmingDeleteId(current.id)}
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
          )}
        </div>

        {list.length > 0 && (
          <div className="border-t border-line p-4 sm:p-5">
            {canLoadMore ? (
              <button
                type="button"
                onClick={() => onLoadMore?.()}
                disabled={loadingMore}
                className="w-full rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
              >
                {loadingMore ? 'Cargando más firmas…' : 'Cargar más firmas'}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={currentIndex <= 0}
                  aria-label="Firma anterior"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-xl leading-none transition-colors hover:border-brand hover:text-brand disabled:opacity-40"
                >
                  ‹
                </button>
                <span className="font-mono text-xs text-mute">
                  Firma {currentIndex + 1} de {list.length}
                </span>
                <button
                  type="button"
                  onClick={goNext}
                  disabled={currentIndex >= maxIndex}
                  aria-label="Firma siguiente"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-xl leading-none transition-colors hover:border-brand hover:text-brand disabled:opacity-40"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        )}

        {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
      </div>
    </div>,
    document.body,
  )
}
