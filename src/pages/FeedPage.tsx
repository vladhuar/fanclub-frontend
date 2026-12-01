import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { PostFeed } from '../components/PostFeed'
import { useSeo } from '../lib/seo'

/** Página de publicaciones: solo el listado y sus filtros. */
export function FeedPage() {
  const { user } = useAuth()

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
            
            <p className="mt-3 max-w-xl text-mute">
              Todas las publicaciones de la comunidad
            </p>
          </div>
          <Link
            to={user ? '/crear' : '/register'}
            className="self-start rounded-md bg-brand px-5 py-2.5 font-bold text-ink transition-colors hover:bg-white md:self-auto"
          >
            {user ? 'Publicar' : 'Unirme'}
          </Link>
        </div>

        <div className="mt-10">
          <PostFeed variant="feed" />
        </div>
      </div>
    </section>
  )
}
