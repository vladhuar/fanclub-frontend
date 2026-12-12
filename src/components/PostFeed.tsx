import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { brandName } from '../club'
import { FEED_PAGE_SIZE } from '../config'
import { usePosts, type PostsSurface } from '../lib/postsQuery'
import type { FeedSort } from '../types'
import { PostCard } from './PostCard'
import { Alert, Spinner } from './ui'

function FeedSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div key={index} className="animate-pulse rounded-2xl border border-line bg-panel p-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-line" />
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-line" />
              <div className="h-3 w-20 rounded bg-line" />
            </div>
          </div>
          <div className="mt-5 h-8 w-2/3 rounded bg-line" />
          <div className="mt-4 space-y-2">
            <div className="h-3 w-full rounded bg-line" />
            <div className="h-3 w-11/12 rounded bg-line" />
            <div className="h-3 w-3/4 rounded bg-line" />
          </div>
        </div>
      ))}
    </div>
  )
}

interface SurfaceConfig {
  limit: number
  staleTime: number
  showSort: boolean
  showMore: boolean
}

/**
 * Cada superficie tiene su propio cache: Inicio muestra solo las 4 últimas y
 * las conserva 10 min; /feed y los perfiles revalidan a los 30 s.
 */
const SURFACES: Record<PostsSurface, SurfaceConfig> = {
  home: { limit: 4, staleTime: 10 * 60_000, showSort: false, showMore: false },
  feed: { limit: FEED_PAGE_SIZE, staleTime: 30_000, showSort: true, showMore: true },
  profile: { limit: FEED_PAGE_SIZE, staleTime: 30_000, showSort: true, showMore: true },
}

/**
 * Listado de publicaciones con sus filtros.
 * Se reutiliza en el inicio (dentro de "Las novedades"), en /feed y en el
 * perfil público (filtrando por autor).
 */
export function PostFeed({
  heading,
  authorId,
  variant = 'feed',
}: {
  heading?: string
  authorId?: string
  variant?: PostsSurface
}) {
  const { user, ready } = useAuth()
  const config = SURFACES[variant]
  const [sort, setSort] = useState<FeedSort>('recent')

  // Inicio siempre muestra lo más reciente y no ofrece el selector de orden.
  const activeSort: FeedSort = config.showSort ? sort : 'recent'

  const {
    data,
    error,
    isPending,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = usePosts({
    surface: variant,
    sort: activeSort,
    authorId,
    userId: user?.id,
    limit: config.limit,
    staleTime: config.staleTime,
    enabled: ready,
  })

  const posts = data?.pages.flatMap((page) => page.data ?? []) ?? []
  const total = data?.pages[0]?.pagination.total ?? null
  const loading = !ready || isPending
  const errorMessage =
    error instanceof Error
      ? error.message
      : error
        ? 'No pudimos cargar el feed.'
        : null

  return (
    <div>
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          {heading && (
            <h2 className="font-display text-5xl uppercase leading-none md:text-6xl">{heading}</h2>
          )}
          <p className={heading ? 'mt-3 text-mute' : 'text-sm text-mute'}>
            {total !== null
              ? `${total} ${total === 1 ? 'publicación' : 'publicaciones'} de la comunidad`
              : 'Lo último de la comunidad'}
          </p>
        </div>

        {config.showSort && (
          <div
            role="group"
            aria-label="Ordenar publicaciones"
            className="flex w-full gap-2 sm:w-auto"
          >
            <button
              type="button"
              onClick={() => setSort('recent')}
              aria-pressed={sort === 'recent'}
              className={`flex-1 rounded-md border px-4 py-2 text-sm font-bold transition-colors sm:flex-none ${
                sort === 'recent' ? 'border-brand bg-brand text-ink' : 'border-line hover:border-brand'
              }`}
            >
              Recientes
            </button>
            <button
              type="button"
              onClick={() => setSort('likes')}
              aria-pressed={sort === 'likes'}
              className={`flex-1 rounded-md border px-4 py-2 text-sm font-bold transition-colors sm:flex-none ${
                sort === 'likes' ? 'border-brand bg-brand text-ink' : 'border-line hover:border-brand'
              }`}
            >
              Más gustadas
            </button>
          </div>
        )}
      </div>

      <div className="mt-8 space-y-5">
        {loading && <FeedSkeleton />}

        {!loading && errorMessage && posts.length === 0 && (
          <div className="space-y-4">
            <Alert tone="error">{errorMessage}</Alert>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-md border border-line px-5 py-2.5 font-bold hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        )}

        {!loading && errorMessage && posts.length > 0 && (
          <Alert tone="error">{errorMessage}</Alert>
        )}

        {!loading && !errorMessage && posts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
            <p className="font-display text-4xl uppercase">
              {authorId ? 'Sin publicaciones todavía' : 'Todavía no hay historias'}
            </p>
            <p className="mx-auto mt-3 max-w-md text-mute">
              {authorId
                ? 'Cuando este miembro publique, sus historias van a aparecer aquí.'
                : user
                  ? 'Sé la primera persona en compartir un logro con la comunidad.'
                  : 'Cuando los miembros publiquen, sus historias aparecerán aquí.'}
            </p>
            {!authorId &&
              (user ? (
                <Link
                  to="/feed?compose=1"
                  className="mt-6 inline-block rounded-md bg-brand px-6 py-3 font-bold text-ink hover:bg-white"
                >
                  Crear la primera publicación
                </Link>
              ) : (
                <Link
                  to="/register"
                  className="mt-6 inline-block rounded-md bg-brand px-6 py-3 font-bold text-ink hover:bg-white"
                >
                  Unirme a {brandName}
                </Link>
              ))}
          </div>
        )}

        {!loading &&
          posts.map((post) => <PostCard key={post.id} post={post} />)}

        {!loading && !errorMessage && config.showMore && hasNextPage && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => void fetchNextPage()}
              disabled={isFetchingNextPage}
              className="rounded-md border border-line px-6 py-3 font-bold transition-colors hover:border-brand disabled:opacity-60"
            >
              {isFetchingNextPage ? <Spinner label="Cargando…" /> : 'Ver más'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
