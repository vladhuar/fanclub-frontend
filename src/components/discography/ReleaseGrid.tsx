import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  initials,
  readableText,
  releaseCover,
  releasePath,
  type Release,
  type ReleaseGroup,
} from '../../lib/discography'

/**
 * Catálogo de lanzamientos agrupado por sección. Cada tarjeta es un enlace
 * real a la ficha del álbum (`/discografia/:album`), así el rastreo encuentra
 * una URL por disco en lugar de un estado dentro de la misma página.
 */
export function ReleaseGrid({ groups }: { groups: ReleaseGroup[] }) {
  return (
    <div className="mt-10 space-y-12">
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`seccion-${group.id}`}>
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
            <h2
              id={`seccion-${group.id}`}
              className="font-display text-3xl uppercase leading-none"
            >
              {group.label}
            </h2>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-mute">
              {group.releases.length}{' '}
              {group.releases.length === 1 ? 'lanzamiento' : 'lanzamientos'}
            </span>
          </div>

          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {group.releases.map((release) => (
              <li key={release.id}>
                <ReleaseTile release={release} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Tarjeta del catálogo: portada, título y año. Todo el bloque es el enlace. */
function ReleaseTile({ release }: { release: Release }) {
  const cover = releaseCover(release)
  const [coverFailed, setCoverFailed] = useState(false)
  const showCover = Boolean(cover) && !coverFailed
  const meta = [
    release.year,
    release.type,
    release.tracks.length > 0
      ? `${release.tracks.length} ${release.tracks.length === 1 ? 'canción' : 'canciones'}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Link
      to={releasePath(release.id)}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-panel transition-colors hover:border-brand focus-visible:border-brand focus-visible:outline-none"
    >
      <span
        className="relative block aspect-[4/3] overflow-hidden"
        style={{
          background: `linear-gradient(145deg, ${release.accent} 0%, rgb(var(--color-ink)) 130%)`,
        }}
      >
        {showCover ? (
          <img
            src={cover ?? ''}
            alt={`Portada del álbum ${release.title} de José Madero`}
            loading="lazy"
            decoding="async"
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <span
            className="grid h-full w-full place-items-center font-display text-5xl uppercase leading-none"
            style={{ color: readableText(release.accent) }}
          >
            {initials(release.title) || '♪'}
          </span>
        )}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-transparent"
        />
        <span className="absolute inset-x-0 bottom-0 block p-3">
          <span className="block truncate font-display text-2xl uppercase leading-none text-paper">
            {release.title}
          </span>
        </span>
      </span>

      <span className="flex flex-1 flex-col justify-between gap-2 p-4">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-mute">{meta}</span>
        {release.description && (
          <span className="line-clamp-2 text-sm text-mute">{release.description}</span>
        )}
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-brand">
          Ver álbum →
        </span>
      </span>
    </Link>
  )
}
