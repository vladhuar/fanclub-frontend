import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ReleaseCard } from '../components/discography/ReleaseCard'
import { ReleaseTabs } from '../components/discography/ReleaseTabs'
import { Alert, Spinner } from '../components/ui'
import {
  SECTIONS,
  normalizeRelease,
  type Discography,
  type DiscographyFile,
  type Release,
  type ReleaseGroup,
  type SectionId,
} from '../lib/discography'
import { useSeo } from '../lib/seo'
import { usePlayer } from '../player/PlayerContext'

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: Discography }
  | { status: 'error'; message: string }

/** Sección estática: carga la discografía desde un JSON con fetch. */
export function DiscographyPage() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [searchParams, setSearchParams] = useSearchParams()
  const { current } = usePlayer()

  // El álbum seleccionado vive en `?album=`, así que el canonical siempre
  // apunta a la página base para evitar URLs duplicadas.
  useSeo({
    title: 'Discografía de José Madero — JMV Fans',
    description:
      'Discografía completa de José Madero: álbumes, EPs y colaboraciones con enlaces para escuchar.',
    path: '/discografia',
  })

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/discography.json`)
      if (!response.ok) {
        throw new Error(`No pudimos cargar la discografía (${response.status}).`)
      }
      const file = (await response.json()) as DiscographyFile
      if (!Array.isArray(file.releases)) {
        throw new Error('El archivo de discografía no tiene una lista de lanzamientos.')
      }
      setState({
        status: 'ready',
        data: {
          title: file.title ?? 'Discografía',
          intro: file.intro ?? '',
          updated_at: file.updated_at,
          releases: file.releases.map(normalizeRelease),
        },
      })
    } catch (cause) {
      setState({
        status: 'error',
        message: cause instanceof Error ? cause.message : 'No pudimos cargar la discografía.',
      })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, attempt])

  const groups = useMemo<ReleaseGroup[]>(() => {
    if (state.status !== 'ready') return []

    return SECTIONS.map((section) => ({
      ...section,
      releases: state.data.releases.filter((release) => release.section === section.id),
    })).filter((group) => group.releases.length > 0)
  }, [state])

  const selected = useMemo<Release | undefined>(() => {
    if (state.status !== 'ready') return undefined

    const requested = searchParams.get('album')
    return (
      state.data.releases.find((release) => release.id === requested) ??
      groups[0]?.releases[0]
    )
  }, [state, searchParams, groups])

  // Mantiene la URL apuntando al lanzamiento visible sin agregar historial.
  useEffect(() => {
    if (state.status !== 'ready' || !selected) return
    if (searchParams.get('album') === selected.id) return
    setSearchParams({ album: selected.id }, { replace: true })
  }, [state.status, selected, searchParams, setSearchParams])

  const selectRelease = (releaseId: string) => {
    if (releaseId === selected?.id) return
    setSearchParams({ album: releaseId })
  }

  const selectSection = (section: SectionId) => {
    const group = groups.find((item) => item.id === section)
    const first = group?.releases[0]
    if (first) selectRelease(first.id)
  }

  const totalTracks =
    state.status === 'ready'
      ? state.data.releases.reduce((sum, release) => sum + release.tracks.length, 0)
      : 0

  return (
    <section className="grunge">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Música</p>
        <h1 className="mt-2 font-display text-[clamp(2.8rem,8vw,6rem)] uppercase leading-none">
          Discografía
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-mute">
          {state.status === 'ready'
            ? state.data.intro
            : 'Lanzamientos, sesiones y colaboraciones del club en un solo lugar.'}
        </p>

        {state.status === 'loading' && (
          <div className="mt-10 grid place-items-center rounded-2xl border border-line bg-panel py-20">
            <Spinner label="Cargando discografía…" />
          </div>
        )}

        {state.status === 'error' && (
          <div className="mt-10 space-y-4">
            <Alert tone="error">{state.message}</Alert>
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line py-4 text-xs font-bold uppercase tracking-[0.16em] text-mute">
              <span>{state.data.releases.length} lanzamientos</span>
              <span>{totalTracks} canciones</span>
              
            </div>

            {selected ? (
              <>
                <div className="mt-8">
                  <ReleaseTabs
                    groups={groups}
                    activeSection={selected.section}
                    activeReleaseId={selected.id}
                    playingReleaseId={current?.sourceId}
                    onSectionChange={selectSection}
                    onReleaseChange={selectRelease}
                  />
                </div>

                <div
                  id="release-panel"
                  role="tabpanel"
                  aria-labelledby={`release-tab-${selected.id}`}
                  className="mt-6"
                >
                  <ReleaseCard key={selected.id} release={selected} />
                </div>
              </>
            ) : (
              <div className="mt-10 rounded-2xl border border-line bg-panel p-10 text-center text-mute">
                Todavía no hay lanzamientos publicados.
              </div>
            )}

            {state.data.updated_at && (
              <p className="mt-8 text-xs text-mute">
                Última actualización del archivo: {state.data.updated_at}.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}
