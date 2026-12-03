import { useInfiniteQuery } from '@tanstack/react-query'
import type { InfiniteData } from '@tanstack/react-query'
import type { WallListResponse } from '../types'
import { api } from './api'

/** Firmas por página del libro. */
export const WALL_PAGE_SIZE = 20

/** Páginas acumuladas del libro de un miembro. */
export type WallData = InfiniteData<WallListResponse, number>

/**
 * Clave del libro. Incluye la sesión porque `signed_by_me`, `can_manage` y las
 * firmas ocultas cambian entre visitante, miembro, dueño y moderador.
 */
export function wallKey(username: string, userId?: string) {
  return ['wall', username, userId ?? 'anon'] as const
}

/** Libro paginado de un miembro. */
export function useWall({
  username,
  userId,
  enabled = true,
}: {
  username: string
  userId?: string
  enabled?: boolean
}) {
  return useInfiniteQuery({
    queryKey: wallKey(username, userId),
    queryFn: ({ pageParam }) => api.listWall(username, WALL_PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.pagination.offset + last.pagination.limit
      return next < last.pagination.total ? next : undefined
    },
    staleTime: 30_000,
    enabled: enabled && username.length > 0,
  })
}
