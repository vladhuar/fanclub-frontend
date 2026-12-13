import { useEffect, useRef, useState } from 'react'
import {
  accentAlpha,
  accentForeground,
  buildQueue,
  initials,
  readableText,
  releaseCover,
  trackLink,
  type Release,
} from '../../lib/discography'
import { usePlayer } from '../../player/PlayerContext'

/** Lista de temas: enlace a YouTube y botón para reproducir en el sitio. */
function TrackList({ release }: { release: Release }) {
  const { current, isPlaying, play, toggle, pause } = usePlayer()
  const playlistId = release.playlistId
  const activeIndex = current?.sourceId === release.id ? current.cursor : -1
  const queue = buildQueue(release)

  return (
    <ol className="divide-y divide-line border-t border-line">
      {release.tracks.map((track, index) => {
        const active = activeIndex === index
        const link = trackLink(track, playlistId)
        // Se puede reproducir si hay playlist de respaldo o si el tema trae
        // su propio video ID.
        const canPlay = Boolean(playlistId) || Boolean(queue[index]?.videoId)

        const start = () => {
          if (!canPlay) return
          if (active) {
            toggle()
            return
          }
          play({
            sourceId: release.id,
            playlistId,
            title: release.title,
            accent: release.accent,
            tracks: queue,
            startIndex: index,
          })
        }

        // La fila solo inicia o reanuda. Pausar queda únicamente en el botón.
        const playOnly = () => {
          if (!canPlay) return
          if (active) {
            if (!isPlaying) toggle()
            return
          }
          play({
            sourceId: release.id,
            playlistId,
            title: release.title,
            accent: release.accent,
            tracks: queue,
            startIndex: index,
          })
        }

        const label = active && isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`

        return (
          <li
            key={`${release.id}-${index}`}
            aria-current={active ? 'true' : undefined}
            className="group flex items-center gap-3 py-2.5 text-sm transition-colors hover:bg-line/30"
          >
            <span
              className={`w-6 shrink-0 text-right font-mono text-xs ${
                active ? 'text-brand' : 'text-mute'
              }`}
            >
              {String(index + 1).padStart(2, '0')}
            </span>

            {canPlay ? (
              <button
                type="button"
                onClick={playOnly}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
              >
                <span className="sr-only">{active && isPlaying ? 'Pausar' : 'Reproducir'}</span>
                <span
                  className={`truncate font-medium transition-colors group-hover:text-brand ${
                    active ? 'text-brand' : ''
                  }`}
                >
                  {track.title}
                </span>
                {track.featured && (
                  <span className="shrink-0 rounded border border-brand/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand">
                    Destacada
                  </span>
                )}
              </button>
            ) : (
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className={`truncate font-medium ${active ? 'text-brand' : ''}`}>
                  {track.title}
                </span>
                {track.featured && (
                  <span className="shrink-0 rounded border border-brand/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand">
                    Destacada
                  </span>
                )}
              </span>
            )}

            {canPlay && (
              <button
                type="button"
                onClick={start}
                aria-label={label}
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[9px] transition-colors hover:border-brand hover:text-brand ${
                  active ? 'border-brand text-brand' : 'border-line text-paper'
                }`}
              >
                {active && isPlaying ? '❚❚' : '▶'}
              </button>
            )}

            {track.duration && (
              <span
                className={`w-10 shrink-0 text-right font-mono text-xs ${
                  active ? 'text-brand' : 'text-mute'
                }`}
              >
                {track.duration}
              </span>
            )}

            {link && (
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                onClick={pause}
                aria-label={`Abrir ${track.title} en YouTube`}
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-[10px] text-mute transition-colors hover:border-brand hover:text-brand"
              >
                ↗
              </a>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Hueco de la tarjeta que está sonando. El reproductor global se posiciona
 * encima, así el iframe nunca se desmonta al cambiar de ruta.
 */
function PlayerSlot({ sourceId }: { sourceId: string }) {
  const { registerSlot } = usePlayer()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    registerSlot(sourceId, ref.current)
    return () => registerSlot(sourceId, null)
  }, [registerSlot, sourceId])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="aspect-video min-h-[200px] w-full rounded-xl border border-line bg-ink"
    />
  )
}

/** Fachada + reproductor global + lista, para un release con playlist. */
function ReleasePlayer({ release }: { release: Release }) {
  const { current, play, pause } = usePlayer()
  const playlistId = release.playlistId
  const active = current?.sourceId === release.id
  const queue = buildQueue(release)

  if (!playlistId) {
    return release.tracks.length > 0 ? <TrackList release={release} /> : null
  }

  const startPlaylist = () => {
    play({
      sourceId: release.id,
      playlistId,
      title: release.title,
      accent: release.accent,
      tracks: queue,
      startIndex: 0,
    })
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-start">
      <div className="min-w-0">
        {active ? (
          <PlayerSlot sourceId={release.id} />
        ) : (
          <button
            type="button"
            onClick={startPlaylist}
            aria-label={`Reproducir playlist: ${release.title}`}
            className="group relative grid aspect-video w-full place-items-center overflow-hidden rounded-xl border border-line"
            style={{
              background: `linear-gradient(145deg, ${release.accent} 0%, rgb(var(--color-ink)) 130%)`,
            }}
          >
            <span className="absolute inset-0 opacity-30 [background-image:radial-gradient(rgba(255,255,255,.35)_1px,transparent_1.5px)] [background-size:16px_16px]" />
            <span className="relative flex items-center gap-3 rounded-full border border-ink/30 bg-ink/70 px-5 py-3 text-sm font-bold uppercase tracking-wide text-paper transition-transform group-hover:scale-105">
              <span
                aria-hidden="true"
                className="grid h-8 w-8 place-items-center rounded-full bg-brand text-ink"
              >
                ▶
              </span>
              Reproducir playlist
            </span>
          </button>
        )}

        <a
          href={`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`}
          target="_blank"
          rel="noreferrer"
          onClick={pause}
          className="mt-2 inline-block text-xs font-bold uppercase tracking-[0.14em] text-mute transition-colors hover:text-brand"
        >
          Abrir en YouTube ↗
        </a>
      </div>

      {release.tracks.length > 0 && (
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">Playlist</p>
          <p className="mb-2 mt-1 text-xs text-mute">Pulsa un tema para reproducirlo.</p>
          <TrackList release={release} />
        </div>
      )}
    </div>
  )
}

/**
 * Tarjeta del lanzamiento seleccionado. Conserva el diseño actual (portada
 * degradada, título, tipo, descripción y reproductor) y suma el acento del
 * álbum en el borde, la barra superior y el badge.
 */
export function ReleaseCard({ release }: { release: Release }) {
  const accent = release.accent
  const cover = releaseCover(release)
  const [coverFailed, setCoverFailed] = useState(false)
  const showCover = Boolean(cover) && !coverFailed

  return (
    <article
      className="relative overflow-hidden rounded-2xl border bg-panel p-6 md:p-7"
      style={{ borderColor: accentAlpha(accent, 0.38) }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: accent }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full blur-3xl"
        style={{ backgroundColor: accentAlpha(accent, 0.14) }}
      />

      <div className="relative grid gap-6 md:grid-cols-[11rem_1fr]">
        <div
          className="relative aspect-square w-full max-w-[11rem] overflow-hidden rounded-xl"
          style={{
            background: `linear-gradient(145deg, ${accent} 0%, rgb(var(--color-ink)) 130%)`,
          }}
          aria-hidden="true"
        >
          {showCover ? (
            <img
              src={cover ?? ''}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setCoverFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <span className="absolute inset-0 opacity-30 [background-image:radial-gradient(rgba(255,255,255,.35)_1px,transparent_1.5px)] [background-size:16px_16px]" />
              <span
                className="relative grid h-full w-full place-items-center font-display text-5xl uppercase"
                style={{ color: readableText(accent) }}
              >
                {initials(release.title)}
              </span>
            </>
          )}
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-transparent" />
          {release.year !== undefined && (
            <span className="absolute bottom-2 right-3 rounded bg-ink/70 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-paper">
              {release.year}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-4xl uppercase leading-none">{release.title}</h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              style={{
                borderColor: accentAlpha(accent, 0.45),
                backgroundColor: accentAlpha(accent, 0.12),
                color: accentForeground(accent),
              }}
            >
              {release.type}
            </span>
          </div>
          {release.description && (
            <p className="mt-2 max-w-2xl text-mute">{release.description}</p>
          )}
        </div>
      </div>

      {(release.playlistId || release.tracks.length > 0) && (
        <div className="relative mt-6">
          <ReleasePlayer release={release} />
        </div>
      )}
    </article>
  )
}
