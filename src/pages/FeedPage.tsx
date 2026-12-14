import { useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { PostComposerModal } from '../components/PostComposerModal'
import { PostFeed } from '../components/PostFeed'
import { useSeo } from '../lib/seo'

/** Página de publicaciones: listado, filtros y modal para publicar. */
export function FeedPage() {
  const { user, ready } = useAuth()
  const [params, setParams] = useSearchParams()

  // `?compose=1` abre el modal; así los enlaces de "Publicar" de toda la web
  // pueden llevar al feed con el formulario ya abierto.
  const composing = Boolean(user) && params.get('compose') === '1'

  const openComposer = useCallback(() => {
    const next = new URLSearchParams(params)
    next.set('compose', '1')
    setParams(next, { replace: true })
  }, [params, setParams])

  const closeComposer = useCallback(() => {
    const next = new URLSearchParams(params)
    next.delete('compose')
    setParams(next, { replace: true })
  }, [params, setParams])

  // Un invitado que llega con `?compose=1` no debe quedarse con el parámetro
  // pegado: si luego inicia sesión, el modal se abriría solo.
  useEffect(() => {
    if (!ready || user || params.get('compose') !== '1') return
    const next = new URLSearchParams(params)
    next.delete('compose')
    setParams(next, { replace: true })
  }, [params, ready, setParams, user])

  useSeo({
    title: 'Publicaciones de la comunidad — JMV Fans',
    description:
      'Noticias, historias y publicaciones de los fans de José Madero en la comunidad de JMV Fans.',
    path: '/feed',
  })

  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Comunidad</p>

            <h1 className="mt-2 font-display text-[clamp(2.4rem,6vw,4.4rem)] uppercase leading-none">
              Publicaciones de la <span className="text-brand">comunidad</span>
            </h1>

            <p className="mt-3 max-w-xl text-mute">
              Historias, fotos y proyectos que comparten los fans de José Madero en el club.
            </p>
          </div>
          {user ? (
            <button
              type="button"
              onClick={openComposer}
              className="self-start rounded-md bg-brand px-5 py-2.5 font-bold text-ink transition-colors hover:bg-white md:self-auto"
            >
              Publicar
            </button>
          ) : (
            <Link
              to="/register"
              className="self-start rounded-md bg-brand px-5 py-2.5 font-bold text-ink transition-colors hover:bg-white md:self-auto"
            >
              Unirme
            </Link>
          )}
        </div>

        <div className="mt-10">
          <PostFeed variant="feed" />
        </div>
      </div>

      <PostComposerModal open={composing} onClose={closeComposer} />
    </section>
  )
}
