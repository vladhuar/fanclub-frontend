import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { PostCard } from '../components/PostCard'
import { Alert, Spinner } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { useSeo } from '../lib/seo'

/** Ficha pública de una publicación: la misma URL que comparte el botón. */
export function PostDetailPage() {
  const { id } = useParams<{ id: string }>()
  const postId = Number(id)
  const isValidId = Number.isInteger(postId) && postId > 0

  const { data: post, error, isPending, refetch } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => api.getPost(postId),
    enabled: isValidId,
  })

  useSeo({
    title: post ? `${post.title} — JMV Fans` : 'Publicación — JMV Fans',
    description: post
      ? post.content.replace(/\s+/g, ' ').trim().slice(0, 160)
      : 'Publicaciones de la comunidad de fans de José Madero.',
    path: isValidId ? `/publicaciones/${postId}` : undefined,
    type: 'article',
    image: post?.image_url ?? undefined,
  })

  if (!isValidId) {
    return (
      <section className="border-b border-line">
        <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
          <Alert tone="error">No reconocemos esa publicación.</Alert>
        </div>
      </section>
    )
  }

  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
        {isPending && <Spinner label="Cargando publicación…" />}

        {!isPending && error && (
          <div className="space-y-4">
            <Alert tone="error">
              {error instanceof ApiError && error.status === 404
                ? 'No encontramos esa publicación. Puede que se haya eliminado.'
                : error instanceof Error
                  ? error.message
                  : 'No pudimos cargar la publicación.'}
            </Alert>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        )}

        {post && <PostCard post={post} />}
      </div>
    </section>
  )
}
