import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ReleasePlayer } from '../components/discography/ReleasePlayer'
import { Alert, Spinner } from '../components/ui'
import {
  initials,
  readableText,
  releaseCover,
  releaseHeading,
  releasePath,
  type Release,
  type ReleaseGroup,
} from '../lib/discography'
import { SITE_URL, seoDescription, useJsonLd, useSeo } from '../lib/seo'
import { useDiscography } from '../lib/useDiscography'

/** Convierte "4:39" al formato ISO que espera schema.org. */
function isoDuration(value?: string): string | undefined {
  if (!value) return undefined
  const [minutes, seconds] = value.split(':').map(Number)
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return undefined
  return `PT${minutes}M${seconds}S`
}

function aboutDescription(release: Release): string {
  if (release.summary) return release.summary
  if (release.description) return release.description
  return `${release.title} en la discografía de José Madero: tracklist, reproductor y detalles del lanzamiento.`
}

export function AlbumPage() {
  const { album = '' } = useParams<{ album: string }>()
  const { state, groups, retry } = useDiscography()

  const release = useMemo(
    () =>
      state.status === 'ready'
        ? state.data.releases.find((item) => item.id === album)
        : undefined,
    [state, album],
  )

  const notFound = state.status === 'ready' && !release
  const heading = release ? releaseHeading(release) : 'Álbum de José Madero'
  const description = release
    ? seoDescription(aboutDescription(release))
    : 'Discografía de José Madero: álbumes, canciones y detalles de cada lanzamiento en JMV Fans.'

  const cover = release ? releaseCover(release) : null

  useSeo({
    title: release
      ? `${heading}${release.year ? ` (${release.year})` : ''}: canciones y detalles — JMV Fans`
      : 'Álbum de José Madero — JMV Fans',
    description,
    path: release ? releasePath(release.id) : `/discografia/${album}`,
    image: cover ?? undefined,
    type: 'article',
    noindex: notFound,
  })

  useJsonLd(
    'album-jsonld',
    release
      ? {
          '@context': 'https://schema.org',
          '@type': 'MusicAlbum',
          name: release.title,
          url: `${SITE_URL}${releasePath(release.id)}`,
          ...(cover ? { image: cover } : {}),
          ...(release.year ? { datePublished: String(release.year) } : {}),
          albumProductionType: 'https://schema.org/StudioAlbum',
          byArtist: { '@type': 'Person', name: 'José Madero' },
          numTracks: release.tracks.length,
          track: release.tracks.map((track, index) => ({
            '@type': 'MusicRecording',
            name: track.title,
            position: index + 1,
            ...(isoDuration(track.duration) ? { duration: isoDuration(track.duration) } : {}),
          })),
        }
      : {},
  )

  if (state.status === 'loading') {
    return (
      <section className="grunge">
        <div className="mx-auto grid max-w-6xl place-items-center px-5 py-24">
          <Spinner label="Cargando álbum…" />
        </div>
      </section>
    )
  }

  if (state.status === 'error') {
    return (
      <section className="grunge">
        <div className="mx-auto max-w-3xl space-y-4 px-5 py-24">
          <Alert tone="error">{state.message}</Alert>
          <button
            type="button"
            onClick={retry}
            className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
          >
            Reintentar
          </button>
        </div>
      </section>
    )
  }

  if (!release) {
    return (
      <section className="grunge">
        <div className="mx-auto max-w-3xl px-5 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Discografía</p>
          <h1 className="mt-2 font-display text-4xl uppercase leading-none">
            No encontramos ese álbum
          </h1>
          <p className="mt-4 text-mute">
            Puede que el lanzamiento haya cambiado de nombre. Revisa el catálogo completo.
          </p>
          <Link
            to="/discografia"
            className="mt-6 inline-block rounded-md bg-brand px-5 py-2.5 font-bold text-ink transition-colors hover:bg-white"
          >
            Ver la discografía
          </Link>
        </div>
      </section>
    )
  }

  const siblings = releaseSiblings(groups, release)

  return (
    <section className="grunge">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <nav aria-label="Migas de pan" className="text-xs font-bold uppercase tracking-[0.16em] text-mute">
          <Link to="/" className="transition-colors hover:text-brand">
            Inicio
          </Link>
          <span aria-hidden="true"> / </span>
          <Link to="/discografia" className="transition-colors hover:text-brand">
            Discografía
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-paper">{release.title}</span>
        </nav>

        <div className="mt-6 grid gap-8 md:grid-cols-[13rem_1fr] md:items-start">
          <AlbumCover release={release} cover={cover} />

          <div className="min-w-0">
            <h1 className="font-display text-[clamp(2.4rem,6vw,4.6rem)] uppercase leading-[.95]">
              {release.title} <span className="text-brand">de José Madero</span>
            </h1>

            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold uppercase tracking-[0.16em] text-mute">
              <span className="rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 text-brand">
                {release.type}
              </span>
              {release.year !== undefined && <span>{release.year}</span>}
              {release.tracks.length > 0 && (
                <span>{release.tracks.length} canciones</span>
              )}
            </p>

            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-paper/85">
              {aboutDescription(release)}
            </p>

            <p className="mt-4 max-w-2xl text-sm text-mute">
              Escucha {release.title} en el reproductor del club, revisa el tracklist y
              enlaza cada tema a YouTube. Contenido hecho por fans; el audio pertenece a sus
              autores.
            </p>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-line bg-panel p-6 md:p-7">
          <ReleasePlayer release={release} tracksLabel={`Canciones de ${release.title}`} />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          {siblings.previous ? (
            <Link
              to={releasePath(siblings.previous.id)}
              className="group max-w-[45%] text-sm text-mute transition-colors hover:text-brand"
            >
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em]">
                ← Anterior
              </span>
              <span className="block truncate font-display text-xl uppercase text-paper group-hover:text-brand">
                {siblings.previous.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {siblings.next ? (
            <Link
              to={releasePath(siblings.next.id)}
              className="group max-w-[45%] text-right text-sm text-mute transition-colors hover:text-brand"
            >
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em]">
                Siguiente →
              </span>
              <span className="block truncate font-display text-xl uppercase text-paper group-hover:text-brand">
                {siblings.next.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
        </div>

        {siblings.section.length > 1 && (
          <section className="mt-10" aria-labelledby="mas-albumes">
            <h2 id="mas-albumes" className="font-display text-2xl uppercase leading-none">
              Más de la discografía de José Madero
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {siblings.section.map((item) => (
                <li key={item.id}>
                  <Link
                    to={releasePath(item.id)}
                    aria-current={item.id === release.id ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] transition-colors ${
                      item.id === release.id
                        ? 'border-brand bg-brand text-ink'
                        : 'border-line bg-panel text-mute hover:border-brand hover:text-brand'
                    }`}
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </section>
  )
}

/** Portada del álbum con `alt` descriptivo; degradado si la imagen falla. */
function AlbumCover({ release, cover }: { release: Release; cover: string | null }) {
  const [failed, setFailed] = useState(false)
  const showCover = Boolean(cover) && !failed

  return (
    <div
      className="relative aspect-square w-full max-w-[13rem] overflow-hidden rounded-xl border border-line"
      style={{
        background: `linear-gradient(145deg, ${release.accent} 0%, rgb(var(--color-ink)) 130%)`,
      }}
    >
      {showCover ? (
        <img
          src={cover ?? ''}
          alt={`Portada del álbum ${release.title} de José Madero`}
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className="grid h-full w-full place-items-center font-display text-6xl uppercase"
          style={{ color: readableText(release.accent) }}
        >
          {initials(release.title)}
        </span>
      )}
    </div>
  )
}

/** Vecinos dentro de la misma sección, para navegar entre discos. */
function releaseSiblings(groups: ReleaseGroup[], release: Release) {
  const group =
    groups.find((item) => item.id === release.section) ??
    groups.find((item) => item.releases.some((entry) => entry.id === release.id))
  const list = group?.releases ?? []
  const index = list.findIndex((item) => item.id === release.id)

  return {
    section: list,
    previous: index > 0 ? list[index - 1] : undefined,
    next: index >= 0 && index < list.length - 1 ? list[index + 1] : undefined,
  }
}
