import { Link } from 'react-router-dom'
import { club } from '../club'
import { SITE_URL, useJsonLd, useSeo } from '../lib/seo'

/**
 * Presentación del artista y del club. Vive fuera de la navegación principal:
 * se enlaza solo desde el pie, para no competir con la home.
 */
export function AboutPage() {
  useSeo({
    title: 'Quién es José Madero: biografía, discos y el fan club — JMV Fans',
    description:
      'Quién es José Madero: su etapa en Panda, su carrera como solista, los discos y la banda que lo acompaña. Conoce también el fan club no oficial JMV Fans.',
    path: '/sobre',
  })

  useJsonLd('about-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'José Madero',
    alternateName: 'Pepe Madero',
    url: `${SITE_URL}/sobre`,
    jobTitle: 'Cantante y compositor',
    description:
      'Cantante, compositor y abogado mexicano, vocalista de Panda y artista solista desde 2016.',
    sameAs: club.socials.map((social) => social.url),
  })

  return (
    <section className="grunge">
      <div className="mx-auto max-w-3xl px-5 py-16 md:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
          Fan club de José Madero
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.6rem,7vw,4.6rem)] uppercase leading-[.95]">
          Quién es <span className="text-brand">José Madero</span>
        </h1>

        <p className="mt-6 text-lg leading-relaxed text-paper/90">
          José Madero Vizcaíno, conocido por sus fans como Pepe Madero, es un cantante,
          compositor y abogado mexicano. Pasó casi dos décadas al frente de Panda y desde
          2016 construye una carrera como solista en la que ha publicado siete álbumes de
          estudio y un EP.
        </p>

        <h2 className="mt-10 font-display text-3xl uppercase leading-none">
          De Panda a solista
        </h2>
        <p className="mt-3 leading-relaxed text-mute">
          Fue la voz y uno de los fundadores de Panda, la banda de rock alternativo que se
          formó en 1996 y marcó a varias generaciones con discos como{' '}
          <em>Para ti con desprecio</em> y <em>Amantes sunt amentes</em>. El proyecto cerró
          su etapa con un concierto en la Arena Ciudad de México a principios de 2016.
        </p>
        <p className="mt-3 leading-relaxed text-mute">
          Horas después de esa última fecha apareció «Lunes 28», el primer adelanto de su
          carrera en solitario. En abril de ese mismo año llegó <em>Carmesí</em>, su primer
          disco como solista, que obtuvo disco de oro y más tarde platino por ventas. Desde
          entonces publica con regularidad y toca con una banda propia en la que conviven
          teclados, guitarra, bajo, batería, percusión y coros.
        </p>

        <h2 className="mt-10 font-display text-3xl uppercase leading-none">
          Los discos de José Madero
        </h2>
        <p className="mt-3 leading-relaxed text-mute">
          Su discografía solista va de <em>Carmesí</em> (2016) a <em>Querido...</em> (2026),
          pasando por <em>Noche</em> (2017), <em>Alba</em> (2018), <em>Psalmos</em> (2019),
          <em> Giallo</em> (2022) y <em>Sarajevo</em> (2024). En 2023 publicó el EP{' '}
          <em>Aurora</em>. Cada disco tiene su ficha en el sitio con el tracklist completo y
          enlaces para escucharlo.
        </p>
        <p className="mt-4">
          <Link to="/discografia" className="font-bold text-brand hover:text-white">
            Ver la discografía completa de José Madero →
          </Link>
        </p>

        <h2 className="mt-10 font-display text-3xl uppercase leading-none">
          Qué es JMV Fans
        </h2>
        <p className="mt-3 leading-relaxed text-mute">
          JMV Fans es un fan club no oficial de José Madero: un espacio hecho por fans para
          reunir noticias, discografía, audios, covers y publicaciones de la comunidad
          maderista. Aquí puedes escuchar sus discos, compartir lo que haces y generar tu
          credencial digital de miembro.
        </p>
        <p className="mt-3 leading-relaxed text-mute">
          El sitio no representa al artista ni a su equipo, y todo el audio se reproduce
          desde YouTube, donde pertenece a sus autores. Si quieres sumarte a la comunidad,
          el feed está abierto a historias, fotos, covers y proyectos de otros fans.
        </p>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            to="/feed"
            className="rounded-md bg-brand px-5 py-2.5 font-bold text-ink transition-colors hover:bg-white"
          >
            Entrar al feed
          </Link>
          <Link
            to="/audios"
            className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand hover:text-brand"
          >
            Audios y covers
          </Link>
          <Link
            to="/en-vivo"
            className="rounded-md border border-line px-5 py-2.5 font-bold transition-colors hover:border-brand hover:text-brand"
          >
            José Madero en vivo
          </Link>
        </div>

        <p className="mt-10 border-t border-line pt-6 text-sm text-mute">
          ¿Dudas o sugerencias? Escríbenos a{' '}
          <a href={`mailto:${club.email}`} className="font-bold text-brand hover:text-white">
            {club.email}
          </a>
          .
        </p>
      </div>
    </section>
  )
}
