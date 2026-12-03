import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Avatar } from '../components/Avatar'
import { Alert, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useFeatureFlag } from '../lib/features'
import { formatPostDate, pluralize } from '../lib/format'
import { NOTIFICATION_PAGE_SIZE, useNotifications } from '../lib/notificationQuery'
import { useSeo } from '../lib/seo'

/** Bandeja de avisos internos: firmas recibidas e invitaciones para firmar. */
export function NotificationsPage() {
  const { user } = useAuth()
  const enabled = useFeatureFlag('notifications')
  const queryClient = useQueryClient()

  const list = useNotifications({ userId: user?.id, enabled })
  const notifications = list.data?.pages.flatMap((page) => page.data ?? []) ?? []
  const total = list.data?.pages[0]?.pagination.total ?? 0
  const unread = list.data?.pages[0]?.unread_count ?? 0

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

  useSeo({
    title: 'Notificaciones — JMV Fans',
    description: 'Tus avisos de firmas e invitaciones en la comunidad de JMV Fans.',
    path: '/notificaciones',
  })

  if (!enabled) {
    return (
      <section className="border-b border-line">
        <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Tu cuenta</p>
          <h1 className="mt-1 font-display text-4xl uppercase leading-none">Notificaciones</h1>
          <div className="mt-6">
            <Alert tone="info">
              Las notificaciones todavía no están disponibles para tu cuenta. Vuelve más tarde.
            </Alert>
          </div>
          <Link
            to="/feed"
            className="mt-6 inline-block rounded-md border border-line px-5 py-2.5 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
          >
            Ir al feed
          </Link>
        </div>
      </section>
    )
  }

  const actionError = markRead.error ?? markAll.error
  const errorMessage =
    list.error instanceof Error
      ? list.error.message
      : list.error
        ? 'No pudimos cargar tus notificaciones.'
        : null

  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Tu cuenta</p>
            <h1 className="mt-1 font-display text-4xl uppercase leading-none">Notificaciones</h1>
            <p className="mt-2 text-sm text-mute">
              {total} {pluralize(total, 'aviso', 'avisos')}
              {unread > 0 && <> · {unread} sin leer</>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => markAll.mutate()}
            disabled={unread === 0 || markAll.isPending}
            className="rounded-md border border-line px-4 py-2.5 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60"
          >
            {markAll.isPending ? 'Marcando…' : 'Marcar todas como leídas'}
          </button>
        </div>

        {actionError && (
          <div className="mt-5">
            <Alert tone="error">
              {actionError instanceof Error
                ? actionError.message
                : 'No pudimos actualizar las notificaciones.'}
            </Alert>
          </div>
        )}

        {list.isPending ? (
          <div className="mt-8">
            <Spinner label="Cargando notificaciones…" />
          </div>
        ) : errorMessage && notifications.length === 0 ? (
          <div className="mt-8 space-y-4">
            <Alert tone="error">{errorMessage}</Alert>
            <button
              type="button"
              onClick={() => void list.refetch()}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-mute">
            Todavía no tienes avisos. Cuando alguien firme tu libro o te invite a firmar, aparecerá
            aquí.
          </p>
        ) : (
          <ul className="mt-8 space-y-3">
            {notifications.map((notification) => {
              const name = notification.actor?.name ?? 'Un miembro'
              return (
                <li key={notification.id}>
                  <Link
                    to={notification.url}
                    onClick={() => {
                      if (!notification.read) markRead.mutate(notification.id)
                    }}
                    className={`block rounded-2xl border p-4 transition-colors hover:border-brand ${
                      notification.read ? 'border-line bg-panel/60' : 'border-brand/40 bg-panel'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Avatar
                        name={notification.actor?.name ?? 'Miembro'}
                        src={notification.actor?.avatar_url}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm leading-relaxed text-paper/90">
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
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}

        {errorMessage && notifications.length > 0 && (
          <div className="mt-4">
            <Alert tone="error">{errorMessage}</Alert>
          </div>
        )}

        {!list.isPending && total > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-mute">
            <span>
              Mostrando {notifications.length} de {total}{' '}
              {pluralize(total, 'aviso', 'avisos')}
            </span>
            {list.hasNextPage ? (
              <button
                type="button"
                onClick={() => void list.fetchNextPage()}
                disabled={list.isFetchingNextPage}
                className="rounded-md border border-line px-4 py-2 text-sm font-bold text-paper transition-colors hover:border-brand disabled:opacity-60"
              >
                {list.isFetchingNextPage
                  ? 'Cargando…'
                  : `Ver ${Math.min(NOTIFICATION_PAGE_SIZE, total - notifications.length)} más`}
              </button>
            ) : (
              <span>Fin de los avisos</span>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
