import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  SECTIONS,
  normalizeRelease,
  type Discography,
  type DiscographyFile,
  type ReleaseGroup,
} from './discography'

export type DiscographyState =
  | { status: 'loading' }
  | { status: 'ready'; data: Discography }
  | { status: 'error'; message: string }

/**
 * Carga el JSON de la discografía y lo agrupa por sección. Lo comparten el
 * catálogo (`/discografia`) y la ficha de cada álbum, así ambas páginas leen
 * la misma fuente y el JSON se puede cachear desde el navegador.
 */
export function useDiscography() {
  const [state, setState] = useState<DiscographyState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    fetch(`${import.meta.env.BASE_URL}data/discography.json`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`No pudimos cargar la discografía (${response.status}).`)
        }
        const file = (await response.json()) as DiscographyFile
        if (!Array.isArray(file.releases)) {
          throw new Error('El archivo de discografía no tiene una lista de lanzamientos.')
        }
        if (cancelled) return
        setState({
          status: 'ready',
          data: {
            title: file.title ?? 'Discografía',
            intro: file.intro ?? '',
            updated_at: file.updated_at,
            releases: file.releases.map(normalizeRelease),
          },
        })
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setState({
          status: 'error',
          message:
            cause instanceof Error ? cause.message : 'No pudimos cargar la discografía.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [attempt])

  const groups = useMemo<ReleaseGroup[]>(() => {
    if (state.status !== 'ready') return []

    return SECTIONS.map((section) => ({
      ...section,
      releases: state.data.releases.filter((release) => release.section === section.id),
    })).filter((group) => group.releases.length > 0)
  }, [state])

  return { state, groups, retry }
}
