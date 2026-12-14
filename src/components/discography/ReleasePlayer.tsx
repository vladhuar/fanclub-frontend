import { useEffect, useRef } from 'react'
import {
  buildQueue,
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

interface ReleasePlayerProps {
  release: Release
  /** Título de la lista de temas; por defecto "Playlist". */
  tracksLabel?: string
}

/**
 * Fachada + reproductor global + lista de temas de un lanzamiento. Se usa en
 * la ficha del álbum (`/discografia/:album`).
 */
export function ReleasePlayer({ release, tracksLabel = 'Playlist' }: ReleasePlayerProps) {
  const { current, play, pause } = usePlayer()
  const playlistId = release.playlistId
  const active = current?.sourceId === release.id
  const queue = buildQueue(release)

  if (!playlistId) {
    if (release.tracks.length === 0) return null

    return (
      <div className="min-w-0">
        <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
          {tracksLabel}
        </h2>
        <div className="mt-2">
          <TrackList release={release} />
        </div>
      </div>
    )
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
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
            {tracksLabel}
          </h2>
          <p className="mb-2 mt-1 text-xs text-mute">Pulsa un tema para reproducirlo.</p>
          <TrackList release={release} />
        </div>
      )}
    </div>
  )
}
