import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { club } from '../club'
import { Hero } from '../components/Hero'
import { PostFeed } from '../components/PostFeed'
import { useSeo } from '../lib/seo'

/** Inicio: hero, lema, últimas publicaciones y llamada a sumarse. */
export function HomePage() {
  const { user } = useAuth()

  useSeo({
    title: 'JMV Fans — Fan Club de José Madero | Noticias, música y comunidad',
    description:
      'Fan club no oficial de José Madero: noticias, discografía, historias de fans, credencial digital y comunidad maderista.',
    path: '/',
  })
  const marqueeItems = [
    ...club.home.marquee,
    ...club.home.marquee,
    ...club.home.marquee,
    ...club.home.marquee,
  ]

  return (
    <>
      <Hero />

      {/* MARQUEE */}
      <section className="overflow-hidden bg-brand py-5 text-ink" aria-label="Lema">
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-4xl uppercase">
          {marqueeItems.map((item, index) => (
            <span key={`${item}-${index}`} className="flex items-center gap-10">
              {item}
              <span aria-hidden="true">★</span>
            </span>
          ))}
        </div>
      </section>

      {/* FEED */}
      <section id="feed" className="border-b border-line">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <PostFeed heading={club.home.feedHeading} variant="home" />
        </div>
      </section>

      {/* MEMBRESÍA */}
      <section className="grunge">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-5xl uppercase md:text-6xl">
            {club.home.membership.titleLines.map((line) => (
              <span key={line}>
                {line}
                <br />
              </span>
            ))}
          </h2>
          <p className="mt-4 max-w-xl text-lg text-mute">{club.home.membership.description}</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {club.home.membership.cards.map((card) => (
              <article
                key={card.title}
                className={
                  'primary' in card && card.primary
                    ? 'rounded-2xl bg-brand p-7 text-ink'
                    : 'rounded-2xl border border-line bg-panel p-7'
                }
              >
                <h3 className="font-display text-3xl uppercase">{card.title}</h3>
                <p className={'primary' in card && card.primary ? 'mt-3' : 'mt-3 text-mute'}>
                  {card.body}
                </p>
              </article>
            ))}
          </div>
          <Link
            to={user ? '/feed?compose=1' : '/register'}
            className="mt-10 inline-block rounded-md bg-paper px-8 py-4 font-display text-2xl uppercase tracking-wide text-ink transition-colors hover:bg-brand"
          >
            {user ? club.home.membership.ctaMember : club.home.membership.ctaGuest}
          </Link>
        </div>
      </section>
    </>
  )
}
