import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { NotificationListResponse } from '../types'
import { api } from './api'

/** Avisos por página de la bandeja. */
export const NOTIFICATION_PAGE_SIZE = 20

/** Clave de la lista, separada por usuario para no mezclar sesiones. */
export function notificationListKey(userId?: string) {
  return ['notifications', 'list', userId ?? 'anon'] as const
}

/** Clave del contador de no leídas que usa la campana. */
export function unreadNotificationsKey(userId?: string) {
  return ['notifications', 'unread', userId ?? 'anon'] as const
}

/** Bandeja paginada del usuario autenticado. */
export function useNotifications({
  userId,
  enabled = true,
}: {
  userId?: string
  enabled?: boolean
}) {
  return useInfiniteQuery({
    queryKey: notificationListKey(userId),
    queryFn: ({ pageParam }) => api.listNotifications(NOTIFICATION_PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last: NotificationListResponse) => {
      const next = last.pagination.offset + last.pagination.limit
      return next < last.pagination.total ? next : undefined
    },
    staleTime: 15_000,
    enabled: enabled && Boolean(userId),
  })
}

/**
 * Contador de no leídas para la campana. Se actualiza cada minuto y al volver
 * a la pestaña, sin bloquear el resto de la interfaz.
 */
export function useUnreadNotifications({
  userId,
  enabled = true,
}: {
  userId?: string
  enabled?: boolean
}) {
  return useQuery({
    queryKey: unreadNotificationsKey(userId),
    queryFn: () => api.getUnreadNotificationCount(),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    enabled: enabled && Boolean(userId),
  })
}
