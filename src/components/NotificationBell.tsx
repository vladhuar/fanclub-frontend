import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useFeatureFlag } from '../lib/features'
import { useUnreadNotifications } from '../lib/notificationQuery'

/**
 * Campana del encabezado. Solo aparece con la bandera de notificaciones activa
 * y sesión iniciada; muestra cuántos avisos quedan sin leer.
 */
export function NotificationBell() {
  const { user } = useAuth()
  const enabled = useFeatureFlag('notifications')
  const unread = useUnreadNotifications({
    userId: user?.id,
    enabled: enabled && Boolean(user),
  })

  if (!enabled || !user) return null

  const count = unread.data?.count ?? 0
  const label =
    count > 0
      ? `Notificaciones: ${count} sin leer`
      : 'Notificaciones'

  return (
    <Link
      to="/notificaciones"
      aria-label={label}
      title={label}
      className="relative grid h-10 w-10 place-items-center rounded-md border border-line text-mute transition-colors hover:border-brand hover:text-brand"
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
    </Link>
  )
}
