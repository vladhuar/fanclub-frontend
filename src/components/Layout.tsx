import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { brandName, club } from '../club'
import { useLiveChat } from '../live/LiveChatContext'
import { usePlayer } from '../player/PlayerContext'
import { Avatar } from './Avatar'
import { NotificationBell } from './NotificationBell'
import { SocialLinks } from './SocialLinks'
import { SupportModal } from './SupportModal'
import { WelcomeModal, loadWelcome } from './WelcomeModal'

const WELCOME_STORAGE_KEY = 'hub3-welcome-date'

/** Fecha local en formato YYYY-MM-DD para el aviso diario. */
function todayKey(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function readWelcomeDate(): string | null {
  try {
    return localStorage.getItem(WELCOME_STORAGE_KEY)
  } catch {
    // Almacenamiento bloqueado (modo privado): se comporta como no visitado.
    return null
  }
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `transition-colors hover:text-brand ${isActive ? 'text-brand' : ''}`

/** Cabecera, contenido y pie comunes a todas las rutas. */
export function Layout() {
  const { user, logout } = useAuth()
  const { mode: playerMode } = usePlayer()
  const { available: chatAvailable, open: chatOpen, docked: chatDocked, toggle: toggleChat } =
    useLiveChat()
  const [menuOpen, setMenuOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin'
  const year = new Date().getFullYear()

  const closeSupport = useCallback(() => setSupportOpen(false), [])
  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false)
    try {
      localStorage.setItem(WELCOME_STORAGE_KEY, todayKey())
    } catch {
      // Sin almacenamiento el aviso vuelve a mostrarse en la próxima visita.
    }
  }, [])

  // Aviso de primera vista: una vez por navegador y por día.
  useEffect(() => {
    if (readWelcomeDate() === todayKey()) return
    let active = true
    loadWelcome()
      .then((data) => {
        if (active && data.enabled !== false) setWelcomeOpen(true)
      })
      .catch(() => {
        // Si el JSON no carga, el sitio sigue funcionando sin aviso.
      })
    return () => {
      active = false
    }
  }, [])

  // Cierra el menú móvil y vuelve arriba al cambiar de ruta.
  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  const handleLogout = async () => {
    // Navegar antes de limpiar la sesión evita que ProtectedRoute redirija a /login.
    navigate('/', { replace: true })
    await logout()
  }

  return (
    <div className="flex min-h-screen flex-col bg-ink text-paper">
      <header
        className="sticky z-50 border-b border-line bg-ink/90 backdrop-blur"
        style={{ top: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-5">
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-3xl leading-none tracking-wide"
            aria-label={`${brandName}, inicio`}
          >
            <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-md bg-brand text-ink">
              {club.logoImage ? (
                <img src={club.logoImage} alt="" className="h-full w-full object-cover" />
              ) : (
                club.logoMark
              )}
            </span>
            <span className="hidden sm:inline">
              {club.name}
              <span className="text-brand">{club.nameAccent}</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-5 text-sm font-medium lg:flex lg:gap-8" aria-label="Principal">
            <NavLink to="/" end className={navLinkClass}>
              Inicio
            </NavLink>
            <NavLink to="/feed" className={navLinkClass}>
              Feed
            </NavLink>
            <NavLink to="/discografia" className={navLinkClass}>
              Discografía
            </NavLink>
            <NavLink to="/audios" className={navLinkClass}>
              Audios
            </NavLink>
            <NavLink to="/en-vivo" className={navLinkClass}>
              En vivo
            </NavLink>
            {/*<button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="transition-colors hover:text-brand"
            >
              Apoyo
            </button>*/}
            <NavLink to="/crear" className={navLinkClass}>
              Publicar
            </NavLink>
            {user ? (
              <>
                <NavLink to={`/u/${user.username}`} className={navLinkClass}>
                  Mi perfil
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}
                <div className="flex items-center gap-3 border-l border-line pl-6">
                  <Link to="/perfil" className="flex items-center gap-2 hover:text-brand">
                    <Avatar name={user.name} src={user.avatar_url} size="sm" />
                    <span className="max-w-[10rem] truncate">{user.name}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-md border border-line px-3 py-2 font-bold transition-colors hover:border-brand hover:text-brand"
                  >
                    Salir
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 border-l border-line pl-6">
                <NavLink to="/login" className={navLinkClass}>
                  Ingresar
                </NavLink>
                <NavLink
                  to="/register"
                  className="rounded-md bg-brand px-4 py-2 font-bold text-ink transition-colors hover:bg-white"
                >
                  Unirme
                </NavLink>
              </div>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {user && (
              <Link
                to="/perfil"
                aria-label="Ir a mi perfil"
                className="flex items-center gap-2 rounded-md border border-line px-2 py-1.5 transition-colors hover:border-brand hover:text-brand lg:hidden"
              >
                <Avatar name={user.name} src={user.avatar_url} size="sm" />
                <span className="max-w-[5.5rem] truncate text-sm font-bold">{user.name}</span>
              </Link>
            )}
            <NotificationBell />
            {chatAvailable && !chatDocked && (
              <button
                type="button"
                onClick={toggleChat}
                aria-label={chatOpen ? 'Cerrar el chat flotante' : 'Abrir el chat flotante'}
                aria-pressed={chatOpen}
                title={chatOpen ? 'Cerrar el chat flotante' : 'Abrir el chat flotante'}
                className={`grid h-10 w-10 place-items-center rounded-md border transition-colors ${
                  chatOpen
                    ? 'border-brand text-brand'
                    : 'border-line hover:border-brand hover:text-brand'
                }`}
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 0 1 11 4h2a8 8 0 0 1 8 8Z" />
                  <path d="M9 12h.01M13 12h.01M17 12h.01" />
                </svg>
              </button>
            )}
            <button
              id="burger"
              type="button"
              className="grid h-10 w-10 place-items-center rounded-md border border-line lg:hidden"
              aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={menuOpen}
              aria-controls="mobileNav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2">
                {menuOpen ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 6h14M3 10h14M3 14h14" />}
              </svg>
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="mobileNav"
            className="border-t border-line bg-ink px-5 pb-4 text-sm font-medium lg:hidden"
            aria-label="Móvil"
          >
            {user && (
              <Link
                to="/perfil"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 border-b border-line py-3"
              >
                <Avatar name={user.name} src={user.avatar_url} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-bold">{user.name}</span>
                  <span className="block truncate text-xs text-mute">@{user.username}</span>
                </span>
              </Link>
            )}
            <NavLink to="/" end className="block py-3">
              Inicio
            </NavLink>
            <NavLink to="/feed" className="block py-3">
              Feed
            </NavLink>
            <NavLink to="/discografia" className="block py-3">
              Discografía
            </NavLink>
            <NavLink to="/audios" className="block py-3">
              Audios
            </NavLink>
            <NavLink to="/en-vivo" className="block py-3">
              En vivo
            </NavLink>
            {/*
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                setSupportOpen(true)
              }}
              className="block w-full py-3 text-left"
            >
              Apoyo
            </button>*/}
            <NavLink to="/crear" className="block py-3">
              Publicar
            </NavLink>
            {user ? (
              <>
                <NavLink to={`/u/${user.username}`} className="block py-3">
                  Mi perfil
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className="block py-3">
                    Admin
                  </NavLink>
                )}
                <button type="button" onClick={handleLogout} className="block py-3 text-left hover:text-brand">
                  Salir
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="block py-3">
                  Ingresar
                </NavLink>
                <NavLink to="/register" className="block py-3 text-brand">
                  Unirme
                </NavLink>
              </>
            )}
          </nav>
        )}
      </header>

      <main className={`flex-1 ${playerMode === 'mini' ? 'pb-24' : ''}`}>
        <Outlet />
      </main>

      <footer className="border-t border-line bg-panel">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between">
          <Link to="/" className="font-display text-3xl">
            {club.name}
            <span className="text-brand">{club.nameAccent}</span>
          </Link>
          <div className="text-sm text-mute">
            <p>{club.tagline}</p>
            <a
              href={`mailto:${club.email}`}
              className="transition-colors hover:text-brand"
            >
              {club.email}
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium">
            <button type="button" onClick={() => setWelcomeOpen(true)} className="hover:text-brand">
              Información
            </button>
            <Link to="/privacidad" className="hover:text-brand">
              Privacidad
            </Link>
            <SocialLinks />
          </div>
        </div>
        <p className="border-t border-line px-5 py-4 text-center text-xs text-mute">
          © {year} {brandName}. {club.description}
        </p>
      </footer>

      <SupportModal open={supportOpen} onClose={closeSupport} />
      <WelcomeModal open={welcomeOpen} onClose={closeWelcome} />
    </div>
  )
}
