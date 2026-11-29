import { useInfiniteQuery } from '@tanstack/react-query'
import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import type { FeedSort, Post, PostListResponse } from '../types'
import { api } from './api'

/** Superficie que consume el feed; cada una tiene su propio cache. */
export type PostsSurface = 'home' | 'feed' | 'profile'

/** Páginas acumuladas del feed para una combinación de filtros y sesión. */
export type PostsData = InfiniteData<PostListResponse, number>

interface UsePostsOptions {
  surface: PostsSurface
  sort: FeedSort
  authorId?: string
  userId?: string
  /** Publicaciones por página (Inicio pide solo las 4 últimas). */
  limit: number
  /** Tiempo que el cache se considera fresco antes de revalidar. */
  staleTime: number
  enabled?: boolean
}

/**
 * Clave del feed. Incluye la superficie, el orden, el autor y la sesión, porque
 * `liked_by_me` cambia entre visitante y miembro autenticado.
 */
export function postsKey({
  surface,
  sort,
  authorId,
  userId,
  limit,
}: Pick<UsePostsOptions, 'surface' | 'sort' | 'authorId' | 'userId' | 'limit'>) {
  return ['posts', { surface, sort, authorId: authorId ?? null, userId: userId ?? 'anon', limit }] as const
}

/** Feed paginado con cache compartida entre Inicio, /feed y perfiles. */
export function usePosts({
  surface,
  sort,
  authorId,
  userId,
  limit,
  staleTime,
  enabled = true,
}: UsePostsOptions) {
  return useInfiniteQuery({
    queryKey: postsKey({ surface, sort, authorId, userId, limit }),
    queryFn: ({ pageParam }) => api.listPosts(sort, limit, pageParam, authorId),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.pagination.offset + last.pagination.limit
      return next < last.pagination.total ? next : undefined
    },
    staleTime,
    enabled,
  })
}

/** Aplica un cambio a una publicación en todas las páginas cacheadas. */
export function updatePostInCache(
  queryClient: QueryClient,
  postId: number,
  updater: (post: Post) => Post,
) {
  queryClient.setQueriesData<PostsData>({ queryKey: ['posts'] }, (data) => {
    if (!data) return data
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        data: page.data?.map((post) => (post.id === postId ? updater(post) : post)) ?? page.data,
      })),
    }
  })
}

/** Quita una publicación de todas las páginas y ajusta el total global. */
export function removePostFromCache(queryClient: QueryClient, postId: number) {
  queryClient.setQueriesData<PostsData>({ queryKey: ['posts'] }, (data) => {
    if (!data) return data
    const exists = data.pages.some((page) => page.data?.some((post) => post.id === postId))
    if (!exists) return data
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        data: page.data?.filter((post) => post.id !== postId) ?? page.data,
        // Cada página repite el total global, así que se ajusta una sola vez.
        pagination: { ...page.pagination, total: Math.max(0, page.pagination.total - 1) },
      })),
    }
  })
}
