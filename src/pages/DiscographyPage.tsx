import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ReleaseGrid } from '../components/discography/ReleaseGrid'
import { Alert, Spinner } from '../components/ui'
import { releasePath } from '../lib/discography'
import { useSeo } from '../lib/seo'
import { useDiscography } from '../lib/useDiscography'

/**
 * Catálogo: una tarjeta por lanzamiento que enlaza a su ficha
 * (`/discografia/:album`). Las URLs antiguas con `?album=` se redirigen a la
 * ruta nueva para no perder enlaces compartidos.
 */
export function DiscographyPage() {
  const { state, groups, retry } = useDiscography()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const legacyAlbum = searchParams.get('album')

  useSeo({
    title: 'Discografía de José Madero: álbumes, singles y colaboraciones — JMV Fans',
    description:
      'Discografía completa de José Madero: Carmesí, Noche, Alba, Psalmos, Giallo, Sarajevo y Querido..., con tracklist y enlaces para escuchar cada disco.',
    path: '/discografia',
  })

  useEffect(() => {
    if (!legacyAlbum) return
    navigate(releasePath(legacyAlbum), { replace: true })
  }, [legacyAlbum, navigate])

  const totalTracks =
    state.status === 'ready'
      ? state.data.releases.reduce((sum, release) => sum + release.tracks.length, 0)
      : 0

  return (
    <section className="grunge">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Música</p>
        <h1 className="mt-2 font-display text-[clamp(2.6rem,7vw,5.5rem)] uppercase leading-none">
          Discografía <span className="text-brand">de José Madero</span>
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-mute">
          Todos los discos de José Madero como solista, sus sencillos y lanzamientos
          independientes. Entra en cada álbum para ver el tracklist, el año y escucharlo en
          el reproductor del club.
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
              onClick={retry}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            {state.data.releases.length > 0 ? (
              <>
                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line py-4 text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  <span>{state.data.releases.length} lanzamientos</span>
                  <span>{totalTracks} canciones</span>
                  {state.data.updated_at && (
                    <span>Actualizado {state.data.updated_at}</span>
                  )}
                </div>

                <ReleaseGrid groups={groups} />
              </>
            ) : (
              <div className="mt-10 rounded-2xl border border-line bg-panel p-10 text-center text-mute">
                Todavía no hay lanzamientos publicados.
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
