import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, clearTokens, getTokens, subscribeSession } from '../lib/api'
import type {
  AuthResponse,
  PendingRegistrationResponse,
  RegisterPayload,
  SessionUser,
} from '../types'

interface AuthContextValue {
  /** Usuario autenticado o null si no hay sesión. */
  user: SessionUser | null
  /** true mientras se restaura la sesión al cargar la app. */
  ready: boolean
  login: (identifier: string, password: string) => Promise<SessionUser>
  /** Entra con el ID token de Google; devuelve `pending` si la cuenta es nueva. */
  googleLogin: (idToken: string) => Promise<AuthResponse | PendingRegistrationResponse>
  register: (payload: RegisterPayload) => Promise<PendingRegistrationResponse>
  logout: () => Promise<void>
  /** Recarga el usuario desde /users/me tras editar el perfil. */
  refreshUser: () => Promise<SessionUser | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Proveedor de sesión: restaura tokens, renueva ante 401 y cierra sesión. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false

    // Si el refresh falla, el cliente limpia los tokens y avisa aquí.
    const unsubscribe = subscribeSession((tokens) => {
      if (!tokens && !cancelled) setUser(null)
    })

    if (getTokens()) {
      api
        .me()
        .then((current) => {
          if (!cancelled) setUser(current)
        })
        .catch(() => {
          if (!cancelled) setUser(null)
        })
        .finally(() => {
          if (!cancelled) setReady(true)
        })
    } else {
      setReady(true)
    }

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const login = useCallback(
    async (identifier: string, password: string) => {
      const auth = await api.login(identifier, password)
      // El feed anónimo cacheado tiene liked_by_me=false; al entrar con sesión
      // hay que pedirlo de nuevo.
      queryClient.removeQueries({ queryKey: ['posts'] })
      setUser(auth.user)
      // /auth/login devuelve UserPublic; /users/me completa email y estado.
      void api.me().then(setUser).catch(() => undefined)
      return auth.user
    },
    [queryClient],
  )

  const googleLogin = useCallback(
    async (idToken: string) => {
      const result = await api.googleLogin(idToken)
      // Si la cuenta ya está activa, el cliente guardó los tokens y la sesión
      // se actualiza igual que en el login normal.
      if ('access_token' in result) {
        queryClient.removeQueries({ queryKey: ['posts'] })
        setUser(result.user)
        void api.me().then(setUser).catch(() => undefined)
      }
      return result
    },
    [queryClient],
  )

  const register = useCallback((payload: RegisterPayload) => api.register(payload), [])

  const logout = useCallback(async () => {
    const refreshToken = getTokens()?.refresh_token
    clearTokens()
    // Sin sesión los likes del miembro no deben sobrevivir en el cache.
    queryClient.removeQueries({ queryKey: ['posts'] })
    setUser(null)
    if (refreshToken) {
      try {
        await api.logout(refreshToken)
      } catch {
        // El token local ya se borró; un fallo remoto no debe bloquear la salida.
      }
    }
  }, [queryClient])

  const refreshUser = useCallback(async () => {
    if (!getTokens()) {
      setUser(null)
      return null
    }
    try {
      const current = await api.me()
      setUser(current)
      return current
    } catch {
      return null
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, login, googleLogin, register, logout, refreshUser }),
    [user, ready, login, googleLogin, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** Hook de acceso a la sesión. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}
