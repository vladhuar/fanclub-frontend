import { useQuery } from '@tanstack/react-query'
import { fetchLive, type LiveConfig } from '../lib/live'

export const LIVE_QUERY_KEY = ['live'] as const

/**
 * Configuración del directo compartida entre la página `/en-vivo` y el chat
 * global. React Query evita pedir el JSON dos veces y refresca el estado al
 * reintentar desde cualquiera de las dos vistas.
 */
export function useLiveConfig() {
  return useQuery<LiveConfig>({
    queryKey: LIVE_QUERY_KEY,
    queryFn: fetchLive,
    staleTime: 60_000,
    retry: 1,
  })
}
