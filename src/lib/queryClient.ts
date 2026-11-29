import { QueryClient } from '@tanstack/react-query'

/**
 * Cache en memoria de las consultas. Vive lo que dura la pestaña: al recargar
 * se vuelve a pedir todo. El feed revalida en segundo plano a los 30 s, así
 * que navegar entre Inicio, /feed y un perfil se siente instantáneo.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 15 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
})
