import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { club } from '../club'
import {
  HERO_MEDIA_KIND,
  HERO_MEDIA_URL,
  HERO_POSTER_URL,
  HERO_VIDEO_END,
  HERO_VIDEO_START,
} from '../config'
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
      className="h-full w-full object-cover object-center"
      src={HERO_MEDIA_URL}
      alt=""
      {...{ fetchpriority: 'high' }}
      decoding="async"
      onError={onFail}
    />
  )
}

/**
 * Hero cinematográfico inspirado en lab3.gg.
 * Usa una imagen o un video propio según `VITE_HERO_*` y cae en la animación
 * CSS cuando la media falla. YouTube ya no se usa como fondo: su reproductor
 * debe quedar visible, sin póster ni overlays encima.
 */
export function Hero() {
  const { user } = useAuth()
  const reducedMotion = usePrefersReducedMotion()
  const [mediaFailed, setMediaFailed] = useState(false)
  const [posterFailed, setPosterFailed] = useState(false)

  const handleMediaFail = useCallback(() => setMediaFailed(true), [])

  const mediaKind = HERO_MEDIA_KIND
  const hasMedia = Boolean(HERO_MEDIA_URL) && !mediaFailed
  // El poster solo se usa debajo de un video propio: si la red o el archivo
  // fallan, se sigue viendo una imagen en lugar de un hueco.
  const showPoster = Boolean(HERO_POSTER_URL) && !posterFailed && mediaKind === 'video'

  return (
    <section
      className={`relative isolate overflow-hidden border-b border-line${
        hasMedia ? (mediaKind === 'video' ? ' hero-has-video' : ' hero-has-image') : ''
      }`}
    >
      {/* Fondo: media opcional y, encima, la misma animación del hero. */}
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {!hasMedia && <div className="hero-aurora" />}

        {hasMedia && (
          <div className="absolute inset-0">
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

            {mediaKind === 'video' ? (
              <DirectVideoHero reducedMotion={reducedMotion} onFail={handleMediaFail} />
            ) : (
              <ImageHero onFail={handleMediaFail} />
            )}
          </div>
        )}

        <div className="hero-grid absolute inset-0 opacity-70" />
        <div className="hero-ring absolute -right-40 top-1/2 h-[44rem] w-[44rem] -translate-y-1/2 rounded-full opacity-60 blur-2xl" />

        {/* La aurora tiñe la portada en modo mezcla y sigue animando. */}
        {hasMedia && <div className="hero-aurora hero-aurora-over" />}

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
