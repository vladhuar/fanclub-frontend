import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { useFeatureFlag } from '../lib/features'
import { formatPostDate } from '../lib/format'
import { useNotifications, useUnreadNotifications } from '../lib/notificationQuery'
import { Avatar } from './Avatar'
import { Spinner } from './ui'

/**
 * Campana del encabezado. Solo aparece con la bandera de notificaciones activa
 * y sesión iniciada. Al pulsarla abre un panel desplegable con los últimos
 * avisos; la bandeja completa queda en `/notificaciones`.
 */
export function NotificationBell() {
  const { user } = useAuth()
  const enabled = useFeatureFlag('notifications')
  const queryClient = useQueryClient()
  const location = useLocation()

  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  const unread = useUnreadNotifications({
    userId: user?.id,
    enabled: enabled && Boolean(user),
  })

  // La lista solo se pide al abrir el panel para no cargarla en cada página.
  const list = useNotifications({
    userId: user?.id,
    enabled: enabled && Boolean(user) && open,
  })
  const notifications = list.data?.pages.flatMap((page) => page.data ?? []) ?? []
  const total = list.data?.pages[0]?.pagination.total ?? 0

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }
  const markRead = useMutation({
    mutationFn: (id: number) => api.markNotificationRead(id),
    onSuccess: invalidate,
  })
  const markAll = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: invalidate,
  })

  // Cierra el panel al navegar.
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  // Cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!enabled || !user) return null

  const count = unread.data?.count ?? 0
  const unreadInPanel = list.data?.pages[0]?.unread_count ?? count
  const label = count > 0 ? `Notificaciones: ${count} sin leer` : 'Notificaciones'
  const errorMessage =
    list.error instanceof Error ? list.error.message : list.error ? 'No pudimos cargar tus avisos.' : null

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="notification-panel"
        className={`relative grid h-10 w-10 place-items-center rounded-md border transition-colors ${
          open
            ? 'border-brand text-brand'
            : 'border-line text-mute hover:border-brand hover:text-brand'
        }`}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
          <path d="M13.7 20a2 2 0 0 1-3.4 0" />
        </svg>
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-ink">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notification-panel"
          role="dialog"
          aria-label="Notificaciones"
          className="absolute -right-12 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2.5rem))] overflow-hidden rounded-xl border border-line bg-panel shadow-[0_18px_40px_rgba(0,0,0,0.55)] sm:right-0"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p className="font-display text-lg uppercase leading-none">Avisos</p>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={unreadInPanel === 0 || markAll.isPending}
              className="shrink-0 text-xs font-bold uppercase tracking-wide text-mute transition-colors hover:text-brand disabled:opacity-50"
            >
              {markAll.isPending ? 'Marcando…' : 'Marcar leídas'}
            </button>
          </div>

          <div className="max-h-[min(60vh,22rem)] overflow-y-auto">
            {list.isPending ? (
              <div className="px-4 py-8 text-center">
                <Spinner label="Cargando avisos…" />
              </div>
            ) : errorMessage && notifications.length === 0 ? (
              <div className="space-y-3 px-4 py-6 text-center">
                <p className="text-sm text-mute">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => void list.refetch()}
                  className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand"
                >
                  Reintentar
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-mute">
                Todavía no tienes avisos.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {notifications.map((notification) => {
                  const name = notification.actor?.name ?? 'Un miembro'
                  return (
                    <li key={notification.id}>
                      <Link
                        to={notification.url}
                        onClick={() => {
                          if (!notification.read) markRead.mutate(notification.id)
                          setOpen(false)
                        }}
                        className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-ink/60 ${
                          notification.read ? '' : 'bg-brand/5'
                        }`}
                      >
                        <Avatar
                          name={notification.actor?.name ?? 'Miembro'}
                          src={notification.actor?.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm leading-snug text-paper/90">
                            <strong className="font-bold text-paper">{name}</strong>{' '}
                            {notification.kind === 'wall_signature'
                              ? 'firmó tu libro.'
                              : 'te invitó a firmar su libro.'}
                          </p>
                          <p className="mt-1 text-xs text-mute">
                            {formatPostDate(notification.created_at)}
                          </p>
                        </div>
                        {!notification.read && (
                          <span
                            className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand"
                            aria-label="Sin leer"
                          />
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-line px-4 py-3 text-center">
            <Link
              to="/notificaciones"
              onClick={() => setOpen(false)}
              className="text-xs font-bold uppercase tracking-[0.14em] text-mute transition-colors hover:text-brand"
            >
              Ver todas{total > 0 ? ` (${total})` : ''}
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
