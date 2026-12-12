import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { club } from '../club'
import {
  HERO_MEDIA_KIND,
  HERO_MEDIA_URL,
  HERO_POSTER_URL,
  HERO_VIDEO_ASPECT,
  HERO_VIDEO_END,
  HERO_VIDEO_START,
  HERO_YOUTUBE_VIDEO_ID,
} from '../config'
import {
  YT_BUFFERING,
  YT_CUED,
  YT_ENDED,
  YT_PAUSED,
  YT_PLAYING,
  YT_UNSTARTED,
  loadYouTubeApi,
  type YTPlayer,
  type YouTubeWindow,
} from '../lib/youtube'
import { Avatar } from './Avatar'
import { SocialLinks } from './SocialLinks'

/** Patrón decorativo que evoca un QR en la credencial del hero. */
const QR_CELLS = [
  1, 1, 1, 1, 1, 0, 1,
  1, 0, 0, 0, 1, 0, 1,
  1, 0, 1, 0, 1, 1, 0,
  1, 0, 0, 0, 1, 0, 1,
  1, 1, 1, 1, 1, 0, 1,
  0, 0, 0, 0, 0, 1, 1,
  1, 1, 0, 1, 1, 0, 0,
]

// Datos de muestra de la credencial del hero: vienen de club.ts y no dependen
// de la sesión, para no exponer información real del visitante.
const SAMPLE_MEMBER = club.hero.sample

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}

interface HeroMediaProps {
  reducedMotion: boolean
  /** Avisa al hero para caer en el poster o en la aurora CSS. */
  onFail: () => void
}

/**
 * Tiempo que el poster tapa el video desde que arranca. YouTube muestra sus
 * controles iniciales (play/pause, anterior/siguiente) durante los primeros
 * segundos; mantener el poster encima evita que se vean.
 */
const HERO_REVEAL_DELAY_MS = 3900

/**
 * Espera tras PLAYING en cada reinicio del loop. YouTube mantiene visibles su
 * control central de play/pause durante ~4,5 s después de cualquier seek, así
 * que el poster tiene que cubrir todo ese lapso.
 */
const HERO_LOOP_REVEAL_DELAY_MS = 4700

/**
 * Fundido con el que el video aparece tras el poster. Es solo estético: no
 * altera los delays de arriba, que son los que tapan los controles de YouTube.
 */
const HERO_REVEAL_FADE_MS = 1100

/**
 * Fondo de YouTube para clubes de artistas. Reproduce solo el fragmento
 * configurado con la IFrame Player API, silenciado, sin controles y en loop
 * exacto (la API no garantiza `end`/`loop` por sí sola).
 */
function YouTubeHero({ reducedMotion, onFail }: HeroMediaProps) {
  const videoId = HERO_YOUTUBE_VIDEO_ID
  const containerRef = useRef<HTMLDivElement>(null)
  // El poster tapa el iframe hasta un instante después de PLAYING: así no se
  // ven el botón de play ni los controles que YouTube muestra al arrancar.
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    if (!videoId || reducedMotion) return

    const container = containerRef.current
    if (!container) return

    // La API reemplaza el nodo de montaje por su iframe. Creamos uno nuevo en
    // cada efecto para que el doble montaje de StrictMode no reutilice un nodo
    // que ya fue reemplazado.
    const mount = document.createElement('div')
    container.appendChild(mount)

    let cancelled = false
    let player: YTPlayer | null = null
    let ready = false
    let timer = 0
    let revealTimer = 0
    // Espera antes de destapar: corta en el loop, larga en el arranque inicial.
    let revealDelay = HERO_REVEAL_DELAY_MS

    const start = HERO_VIDEO_START
    const end = HERO_VIDEO_END

    const restart = (cover = false) => {
      if (!player || cancelled || !ready) return
      if (cover) {
        // El seek hace que YouTube muestre su control central de play/pause
        // mientras rebufferea: tapamos con el poster antes de saltar.
        revealDelay = HERO_LOOP_REVEAL_DELAY_MS
        window.clearTimeout(revealTimer)
        setRevealed(false)
      }
      player.seekTo(start, true)
      player.playVideo()
    }

    // El autoplay puede quedar bloqueado o el player pausarse al perder foco.
    // Reanudamos para que nunca quede visible el botón de play de YouTube.
    const ensurePlaying = () => {
      if (!player || cancelled || !ready) return
      const state = player.getPlayerState()
      if (state !== YT_PLAYING && state !== YT_BUFFERING) player.playVideo()
    }

    // Retraso tras PLAYING antes de descubrir el video: deja pasar el overlay
    // de YouTube (play/pause, anterior/siguiente) bajo el poster.
    const revealSoon = () => {
      window.clearTimeout(revealTimer)
      revealTimer = window.setTimeout(() => {
        if (cancelled || !player) return
        const state = player.getPlayerState()
        // En el loop exigimos PLAYING: si todavía bufferea, el control central
        // de YouTube seguiría visible y conviene dejar el poster encima.
        const isLoop = revealDelay === HERO_LOOP_REVEAL_DELAY_MS
        const canReveal =
          state === YT_PLAYING || (!isLoop && state === YT_BUFFERING)
        if (canReveal) {
          setRevealed(true)
          revealDelay = HERO_REVEAL_DELAY_MS
        }
      }, revealDelay)
    }

    // Al volver a la pestaña, YouTube reanuda y muestra su overlay: tapamos de
    // nuevo con el poster y reiniciamos el fragmento en vez de dejarlo pausado.
    const onVisibilityChange = () => {
      revealDelay = HERO_REVEAL_DELAY_MS
      window.clearTimeout(revealTimer)
      setRevealed(false)
      if (document.visibilityState === 'visible') restart()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    loadYouTubeApi()
      .then(() => {
        if (cancelled) return
        const yt = (window as YouTubeWindow).YT
        if (!yt) return

        player = new yt.Player(mount, {
          width: '100%',
          height: '100%',
          // Sin `videoId` el iframe queda vacío y YouTube muestra su error de
          // configuración (153), así que el poster nunca se descubre.
          videoId,
          // Modo privacidad: el mismo host que usa Elementor para sus fondos.
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: 1,
            mute: 1,
            controls: 0,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            showinfo: 0,
            cc_load_policy: 0,
            // Con fragmento el loop lo hace el reloj de JS; `loop`/`playlist`
            // solo agregan el chrome de playlist (anterior/siguiente).
            ...(end > start ? {} : { loop: 1, playlist: videoId, start: Math.floor(start) }),
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled || !player) return
              ready = true
              player.mute()
              restart()
            },
            onStateChange: (event) => {
              if (event.data === YT_PLAYING) {
                revealSoon()
                return
              }
              // Al terminar el video volvemos al inicio del fragmento tapando
              // con el poster para que no se vea el control de YouTube.
              if (event.data === YT_ENDED) {
                restart(true)
                return
              }
              // Si YouTube queda pausado o en cola, reanudamos de inmediato
              // para que nunca quede visible su botón de play.
              if (
                event.data === YT_PAUSED ||
                event.data === YT_CUED ||
                event.data === YT_UNSTARTED
              ) {
                ensurePlaying()
              }
            },
            onError: () => {
              if (!cancelled) onFail()
            },
          },
        })

        // Un solo reloj vigila dos cosas: que el video siga reproduciendo (si
        // no, YouTube muestra su botón de play) y que el `end` corte a tiempo,
        // porque la API no lo garantiza.
        timer = window.setInterval(() => {
          if (!player || cancelled || !ready) return
          const state = player.getPlayerState()
          if (state !== YT_PLAYING && state !== YT_BUFFERING) {
            player.playVideo()
            return
          }
          if (end > start) {
            const current = player.getCurrentTime()
            if (Number.isFinite(current) && current >= end) restart(true)
          }
        }, 250)
      })
      .catch(() => {
        if (!cancelled) onFail()
      })

    return () => {
      cancelled = true
      if (timer) window.clearInterval(timer)
      window.clearTimeout(revealTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      try {
        player?.destroy()
      } catch {
        // El player pudo no haberse creado todavía.
      }
      player = null
      mount.remove()
    }
  }, [videoId, reducedMotion, onFail])

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Tapadera: el poster (o un fondo opaco si no hay poster) queda encima
          del iframe hasta que el video lleva un momento reproduciendo y, en
          cada loop, hasta que YouTube oculta su control central. */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-10 bg-ink transition-opacity ease-[cubic-bezier(0.22,1,0.36,1)] ${
          revealed ? 'opacity-0' : 'opacity-100'
        }`}
        // Tapar es instantáneo (el icono de YouTube aparece de golpe); destapar
        // se hace con un fundido suave y lento para que el video emerja.
        style={{ transitionDuration: revealed ? `${HERO_REVEAL_FADE_MS}ms` : '0ms' }}
      >
        {HERO_POSTER_URL && (
          <img
            src={HERO_POSTER_URL}
            alt=""
            {...{ fetchpriority: 'high' }}
            decoding="async"
            className="h-full w-full object-cover"
          />
        )}
      </div>
    </div>
  )
}

/** Video propio para clubes que no dependen de contenido de terceros. */
function DirectVideoHero({ reducedMotion, onFail }: HeroMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const start = HERO_VIDEO_START
  const end = HERO_VIDEO_END
  const hasSegment = end > start

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleLoaded = () => {
      if (start > 0) video.currentTime = start
    }
    const handleTimeUpdate = () => {
      if (!hasSegment) return
      if (video.currentTime >= end) {
        video.currentTime = start
        void video.play().catch(() => {})
      }
    }

    video.addEventListener('loadedmetadata', handleLoaded)
    video.addEventListener('timeupdate', handleTimeUpdate)
    return () => {
      video.removeEventListener('loadedmetadata', handleLoaded)
      video.removeEventListener('timeupdate', handleTimeUpdate)
    }
  }, [start, end, hasSegment])

  return (
    <video
      ref={videoRef}
      className="h-full w-full object-cover"
      src={HERO_MEDIA_URL}
      poster={HERO_POSTER_URL || undefined}
      autoPlay={!reducedMotion}
      muted
      loop={!reducedMotion && !hasSegment}
      playsInline
      preload="metadata"
      disablePictureInPicture
      onError={onFail}
      onEnded={() => {
        if (!hasSegment) return
        const video = videoRef.current
        if (!video) return
        video.currentTime = start
        void video.play().catch(() => {})
      }}
    />
  )
}

function ImageHero({ onFail }: { onFail: () => void }) {
  return (
    <img
      className="h-full w-full object-cover"
      src={HERO_MEDIA_URL}
      alt=""
      onError={onFail}
    />
  )
}

/**
 * Hero cinematográfico inspirado en lab3.gg.
 * Usa YouTube, un video propio o una imagen según `VITE_HERO_*` y cae en una
 * animación CSS cuando no hay media o falla su carga.
 */
export function Hero() {
  const { user } = useAuth()
  const reducedMotion = usePrefersReducedMotion()
  const [mediaFailed, setMediaFailed] = useState(false)
  const [posterFailed, setPosterFailed] = useState(false)

  const handleMediaFail = useCallback(() => setMediaFailed(true), [])

  const mediaKind = HERO_MEDIA_KIND
  const hasMedia =
    Boolean(HERO_MEDIA_URL) &&
    !mediaFailed &&
    (mediaKind !== 'youtube' || Boolean(HERO_YOUTUBE_VIDEO_ID))
  // El poster queda debajo del video: si YouTube no permite la inserción o la
  // red falla, se sigue viendo una imagen en lugar de un hueco.
  const showPoster = Boolean(HERO_POSTER_URL) && !posterFailed && mediaKind !== 'image'

  return (
    <section
      className={`relative isolate overflow-hidden border-b border-line${
        hasMedia ? ' hero-has-media' : ''
      }`}
    >
      {/* Fondo: media opcional + aurora CSS de respaldo. */}
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        <div className="hero-aurora" />
        <div className="hero-grid absolute inset-0 opacity-70" />
        <div className="hero-ring absolute -right-40 top-1/2 h-[44rem] w-[44rem] -translate-y-1/2 rounded-full opacity-60 blur-2xl" />

        {/* El video y el poster comparten el contenedor de consulta: el
            recorte "cover" usa la relación de aspecto real del video. */}
        <div
          className="hero-media absolute inset-0"
          style={{ '--hero-media-aspect': HERO_VIDEO_ASPECT } as CSSProperties}
        >
          {showPoster && (
            <img
              className="absolute inset-0 h-full w-full object-cover"
              src={HERO_POSTER_URL}
              alt=""
              {...{ fetchpriority: 'high' }}
              decoding="async"
              onError={() => setPosterFailed(true)}
            />
          )}

          {hasMedia &&
            (mediaKind === 'youtube' ? (
              <YouTubeHero reducedMotion={reducedMotion} onFail={handleMediaFail} />
            ) : mediaKind === 'video' ? (
              <DirectVideoHero reducedMotion={reducedMotion} onFail={handleMediaFail} />
            ) : (
              <ImageHero onFail={handleMediaFail} />
            ))}
        </div>

        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/15" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/35" />
        <div className="hero-sheen absolute inset-0" />
      </div>

      <div className="mx-auto grid min-h-[620px] max-w-6xl items-center gap-12 px-5 py-20 md:min-h-[720px] md:grid-cols-[1.15fr_.85fr] md:py-24">
        <div className="max-w-2xl -translate-y-8">
          <SocialLinks className="mb-6" />

          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-mute backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
            {club.hero.badge}
          </p>

          <h1 className="stamp font-display text-[clamp(3.4rem,9vw,7.5rem)] uppercase leading-[.9] pt-[0.3em] -mt-[0.3em]">
            {club.hero.titleLines.map((line) => (
              <span key={line}>
                {line}
                <br />
              </span>
            ))}
            <span className="text-brand">{club.hero.titleAccent}</span>
          </h1>

          <p className="mt-6 max-w-md text-lg text-paper/80">{club.hero.subtitle}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link
                to="/feed?compose=1"
                className="rounded-md bg-brand px-6 py-3 font-bold text-ink transition-colors hover:bg-white"
              >
                {club.hero.ctaMember}
              </Link>
            ) : (
              <Link
                to="/register"
                className="rounded-md bg-brand px-6 py-3 font-bold text-ink transition-colors hover:bg-white"
              >
                {club.hero.ctaGuest}
              </Link>
            )}
            <Link
              to="/feed"
              className="rounded-md border border-line bg-ink/40 px-6 py-3 font-bold backdrop-blur transition-colors hover:border-brand hover:text-brand"
            >
              {club.hero.ctaSecondary}
            </Link>
          </div>

          <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-6 text-xs font-bold uppercase tracking-[0.16em] text-mute">
            {club.hero.highlights.map((highlight) => (
              <li key={highlight} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                {highlight}
              </li>
            ))}
          </ul>
        </div>

        {/* Credencial flotante: refuerza la identidad y anticipa el QR. */}
        <div className="relative hidden md:block" aria-hidden="true">
          <div className="hero-card relative mx-auto w-full max-w-sm rotate-3">
            <div className="absolute -inset-6 rounded-[2.2rem] bg-brand/20 blur-2xl" />
            <div className="relative overflow-hidden rounded-3xl border border-brand/40 bg-ink/75 p-6 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-display text-3xl leading-none tracking-wide">
                    {club.name}
                    <span className="text-brand">{club.nameAccent}</span>
                  </p>
                  <p className="mt-2 text-[10px] uppercase tracking-[0.3em] text-mute">
                    {SAMPLE_MEMBER.passLabel}
                  </p>
                </div>
                <span className="rounded-full border border-brand/40 bg-brand/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-brand">
                  Activo
                </span>
              </div>

              <div className="mt-10 flex items-end justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={SAMPLE_MEMBER.name} />
                  <div className="min-w-0">
                    <p className="truncate font-bold leading-tight">{SAMPLE_MEMBER.name}</p>
                    <p className="truncate text-sm text-mute">@{SAMPLE_MEMBER.username}</p>
                    <p className="truncate text-[10px] text-mute/80">{SAMPLE_MEMBER.email}</p>
                  </div>
                </div>
                <div className="grid h-24 w-24 shrink-0 grid-cols-7 gap-[2px] rounded-xl bg-paper p-2">
                  {QR_CELLS.map((on, index) => (
                    <span
                      key={index}
                      className={`aspect-square rounded-[1px] ${on ? 'bg-ink' : 'bg-transparent'}`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between border-t border-line pt-4 text-[10px] uppercase tracking-[0.2em] text-mute">
                <span>{SAMPLE_MEMBER.serial}</span>
                <span className="text-brand">{SAMPLE_MEMBER.year}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
