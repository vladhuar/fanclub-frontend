import { Alert, Spinner } from '../components/ui'
import { LiveChatSlot, useLiveChat } from '../live/LiveChatContext'
import { LivePlayerSlot, useLiveStation } from '../live/LiveStationContext'
import { useLiveConfig } from '../live/useLiveConfig'
import { liveWatchUrl, type LiveConfig } from '../lib/live'
import { SITE_NAME, useSeo } from '../lib/seo'

/** Contenido principal del directo: reproductor, estado y chat. */
function LiveContent({ data }: { data: LiveConfig }) {
  const { attached, float, open } = useLiveChat()
  const { error: playerError } = useLiveStation()

  // Con el chat flotante se reserva la columna en escritorio para que la card
  // no quede encima del video; el hueco del chat solo existe cuando está acoplado.
  const showChat = data.chat && attached
  const reserveChatColumn = data.chat && (attached || open)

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
      <p className="mt-2 max-w-2xl text-sm text-mute">
        José Madero en vivo: la estación del club con programación y transmisiones para la
        comunidad maderista.
      </p>

      {data.videoId ? (
        <div
          className={`mt-8 grid gap-6 ${
            reserveChatColumn
              ? 'md:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]'
              : ''
          }`}
        >
          <div className="min-w-0">
            <LivePlayerSlot />
            {playerError && (
              <div className="mt-3">
                <Alert tone="error">{playerError}</Alert>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold uppercase tracking-[0.14em] text-mute">
              <span>La estación sigue visible y suena al navegar</span>
              {data.updatedAt && <span>Actualizado: {data.updatedAt}</span>}
              <a
                href={liveWatchUrl(data.videoId)}
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-brand"
              >
                Abrir transmisión en YouTube ↗
              </a>
              {showChat && (
                <button
                  type="button"
                  onClick={float}
                  title="Separar el chat para que flote"
                  className="hidden items-center gap-1.5 transition-colors hover:text-brand md:inline-flex"
                >
                  <FloatIcon />
                  Chat flotante
                </button>
              )}
            </div>
          </div>

          {showChat && <LiveChatSlot />}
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
  const { data, error, isPending, refetch } = useLiveConfig()

  useSeo({
    title: data
      ? `${data.title}: José Madero en vivo — ${SITE_NAME}`
      : `José Madero en vivo — ${SITE_NAME}`,
    description: data
      ? data.description
      : 'Estación en directo de la comunidad de fans de José Madero, con chat en vivo de YouTube.',
    path: '/en-vivo',
  })

  return (
    <section className="grunge">
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-8 md:pb-16 md:pt-12">
        {isPending && (
          <div className="grid place-items-center rounded-2xl border border-line bg-panel py-20">
            <Spinner label="Cargando la estación…" />
          </div>
        )}

        {error && !isPending && !data && (
          <div className="space-y-4">
            <Alert tone="error">
              {error instanceof Error ? error.message : 'No pudimos cargar la sección en vivo.'}
            </Alert>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand"
            >
              Reintentar
            </button>
          </div>
        )}

        {data && <LiveContent data={data} />}
      </div>
    </section>
  )
}

/** Dos ventanas superpuestas: separa el chat de la página. */
function FloatIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="13" height="13" rx="2" />
      <path d="M11 21h8a2 2 0 0 0 2-2v-8" />
    </svg>
  )
}
