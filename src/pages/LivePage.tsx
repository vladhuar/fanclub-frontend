import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Spinner } from '../components/ui'
import {
  liveChatUrl,
  liveWatchUrl,
  normalizeLive,
  type LiveConfig,
  type LiveFile,
} from '../lib/live'
import { SITE_NAME, useSeo } from '../lib/seo'
import {
  YT_PLAYING,
  loadYouTubeApi,
  type YTPlayer,
  type YouTubeWindow,
} from '../lib/youtube'
import { usePlayer } from '../player/PlayerContext'

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: LiveConfig }
  | { status: 'error'; message: string }

function playerErrorMessage(code: number): string {
  if (code === 101 || code === 150) {
    return 'La transmisión no permite reproducirse fuera de YouTube.'
  }
  if (code === 100) return 'No encontramos la transmisión configurada.'
  if (code === 2) return 'La URL del directo no es válida.'
  if (code === 5) return 'Este navegador no puede reproducir la transmisión.'
  return 'No pudimos reproducir la transmisión.'
}

/**
 * Reproductor del directo con la IFrame Player API. Al arrancar avisa a la
 * página para pausar la música del club y evitar dos audios a la vez.
 */
function LivePlayer({
  videoId,
  title,
  onPlay,
}: {
  videoId: string
  title: string
  onPlay: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // La API reemplaza el nodo de montaje por su iframe. Se crea uno nuevo en
    // cada efecto para que el doble montaje de StrictMode no reuse un nodo ya
    // reemplazado.
    const mount = document.createElement('div')
    mount.className = 'h-full w-full'
    container.appendChild(mount)

    let cancelled = false
    let player: YTPlayer | null = null

    setReady(false)
    setError(null)

    loadYouTubeApi()
      .then(() => {
        if (cancelled) return
        const yt = (window as YouTubeWindow).YT
        if (!yt) return

        player = new yt.Player(mount, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            autoplay: 0,
            controls: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!cancelled) setReady(true)
            },
            onStateChange: (event) => {
              if (!cancelled && event.data === YT_PLAYING) onPlay()
            },
            onError: (event) => {
              if (cancelled) return
              setReady(true)
              setError(playerErrorMessage(event.data))
            },
          },
        })
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setReady(true)
        setError(
          cause instanceof Error
            ? cause.message
            : 'No pudimos cargar el reproductor de YouTube.',
        )
      })

    return () => {
      cancelled = true
      try {
        player?.destroy()
      } catch {
        // El player puede no haberse creado si el script de YouTube falló.
      }
      mount.remove()
    }
  }, [videoId, onPlay])

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-ink">
      <div ref={containerRef} className="absolute inset-0" />

      {!ready && !error && (
        <div className="absolute inset-0 grid place-items-center bg-ink">
          <Spinner label="Cargando transmisión…" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 grid place-items-center bg-ink/95 p-6 text-center">
          <div className="max-w-sm space-y-3">
            <p role="alert" className="text-sm text-mute">
              {error}
            </p>
            <a
              href={liveWatchUrl(videoId)}
              target="_blank"
              rel="noreferrer"
              className="inline-block rounded-md bg-brand px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-white"
            >
              Ver en YouTube ↗
            </a>
          </div>
        </div>
      )}

      <span className="sr-only">{title}</span>
    </div>
  )
}

/** Chat oficial del directo, incrustado desde que se entra a la página. */
function LiveChat({ videoId }: { videoId: string }) {
  const hostname = typeof window === 'undefined' ? '' : window.location.hostname
  const watchUrl = liveWatchUrl(videoId)

  return (
    <aside className="flex h-[70vh] flex-col overflow-hidden rounded-xl border border-line bg-panel md:h-auto">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
          Chat en vivo
        </h2>
        <a
          href={watchUrl}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-bold text-mute transition-colors hover:text-brand"
        >
          YouTube ↗
        </a>
      </header>

      <div className="relative min-h-0 flex-1">
        <iframe
          src={liveChatUrl(videoId, hostname)}
          title="Chat en vivo de YouTube"
          className="absolute inset-0 h-full w-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    </aside>
  )
}

function LiveContent({ data }: { data: LiveConfig }) {
  const { pause } = usePlayer()

  if (!data.enabled) {
    return (
      <div className="mt-10 rounded-2xl border border-line bg-panel p-10 text-center">
        <p className="font-display text-3xl uppercase leading-none">{data.title}</p>
        <p className="mt-4 text-mute">{data.offlineMessage}</p>
      </div>
    )
  }

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Estación</p>
      <h1 className="mt-2 font-display text-[clamp(2.8rem,8vw,6rem)] uppercase leading-none">
        {data.title}
      </h1>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-brand">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            {data.videoId && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-75" />
            )}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
          </span>
          {data.videoId ? 'En vivo' : 'Sin señal'}
        </span>
        {data.schedule && (
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-mute">
            {data.schedule}
          </span>
        )}
      </div>

      <p className="mt-4 max-w-2xl text-lg text-mute">{data.description}</p>

      {data.videoId ? (
        <div
          className={`mt-8 grid gap-6 ${
            data.chat
              ? 'md:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]'
              : ''
          }`}
        >
          <div className="min-w-0">
            <LivePlayer videoId={data.videoId} title={data.title} onPlay={pause} />
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold uppercase tracking-[0.14em] text-mute">
              {data.updatedAt && <span>Actualizado: {data.updatedAt}</span>}
              <a
                href={liveWatchUrl(data.videoId)}
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-brand"
              >
                Abrir transmisión en YouTube ↗
              </a>
            </div>
          </div>

          {data.chat && <LiveChat videoId={data.videoId} />}
        </div>
      ) : (
        <div className="mt-8 space-y-3">
          <Alert tone="info">{data.offlineMessage}</Alert>
          {import.meta.env.DEV && (
            <p className="text-xs text-mute">
              Configurá <code>videoUrl</code> en <code>public/data/live.json</code> con la URL
              del directo.
            </p>
          )}
        </div>
      )}
    </>
  )
}

/** Página estática del directo: configuración en JSON y chat de YouTube. */
export function LivePage() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useSeo({
    title:
      state.status === 'ready'
        ? `${state.data.title} — ${SITE_NAME}`
        : `En vivo — ${SITE_NAME}`,
    description:
      state.status === 'ready'
        ? state.data.description
        : 'Transmisión en directo con su chat en vivo de YouTube.',
    path: '/en-vivo',
  })

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/live.json`, {
        cache: 'no-cache',
      })
      if (!response.ok) {
        throw new Error(`No pudimos cargar la sección en vivo (${response.status}).`)
      }
      const file = (await response.json()) as LiveFile
      setState({ status: 'ready', data: normalizeLive(file) })
    } catch (cause) {
      setState({
        status: 'error',
        message:
          cause instanceof Error ? cause.message : 'No pudimos cargar la sección en vivo.',
      })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, attempt])

  return (
    <section className="grunge">
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-8 md:pb-16 md:pt-12">
        {state.status === 'loading' && (
          <div className="grid place-items-center rounded-2xl border border-line bg-panel py-20">
            <Spinner label="Cargando la estación…" />
          </div>
        )}

        {state.status === 'error' && (
          <div className="space-y-4">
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

        {state.status === 'ready' && <LiveContent data={state.data} />}
      </div>
    </section>
  )
}
