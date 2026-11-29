/**
 * Identidad y contenido estático del club.
 *
 * Este es el único archivo que hay que editar para personalizar una instalación:
 * nombre, colores, textos del inicio y datos de contacto. Los secretos y las
 * URLs de infraestructura (API, storage, dominio) siguen en variables de entorno.
 *
 * Los colores se aplican en runtime como variables CSS, así que cambiarlos acá
 * alcanza para repintar toda la aplicación, incluidos los degradados del hero.
 */

export const club = {
  /** Nombre partido en dos: el acento se pinta con el color de marca. */
  name: 'JMV',
  nameAccent: 'Fans',
  /** Inicial que se muestra en el recuadro del logo. */
  logoMark: 'J',
  /**
   * Logo opcional (PNG/SVG/WebP) que reemplaza la inicial. Ruta pública, por
   * ejemplo `/logo.png` (archivo en `public/logo.png`) o una URL absoluta.
   * Si queda vacío se muestra `logoMark`.
   */
  logoImage: '/querido.jpg' as string,
  /** Identificador corto para nombres de archivo y metadatos. */
  slug: 'hub3',

  tagline: 'Fanpage de jose madero',
  description: 'Construimos comunidad y relato, un logro a la vez.',
  email: 'hola@JMV.club',
  socials: [
    { label: 'Facebook', icon: 'facebook', url: '#' },
    { label: 'Twitter', icon: 'x', url: '#' },
    { label: 'TikTok', icon: 'tiktok', url: '#' },
    { label: 'Instagram', icon: 'instagram', url: '#' },
    { label: 'YouTube', icon: 'youtube', url: '#' },
  ],

  /** Paleta del sitio. Todos los valores son colores hex (#rgb o #rrggbb). */
  theme: {
    /** Fondo principal. */
    ink: '#0e0e12',
    /** Superficie de tarjetas y paneles. */
    panel: '#17171d',
    /** Bordes y separadores. */
    line: '#2a2a33',
    /** Color de marca y acentos. */
    brand: '#2f9e62',
    /** Texto principal sobre fondos oscuros. */
    paper: '#f5f3ee',
    /** Texto secundario. */
    mute: '#a3a3b0',
  },

  hero: {
    badge: 'Comunidad · Historias · Logros',
    /** Dos primeras líneas del título; la tercera va con el color de marca. */
    titleLines: ['Fans de'],
    titleAccent: 'Jose Madero',
    subtitle:
      'Esta es una pagina hecha por un fan para fans, dedicada para compartir noticias, logros y musica de nuestro artista favorito JOSE MADERO.',
    highlights: ['Historias de la comunidad', 'Eventos y logros de nuestro artista favorito'],
    ctaGuest: 'Unirme ahora',
    ctaMember: 'Crear publicación',
    ctaSecondary: 'Ver el feed',
    /** Credencial de muestra del hero (datos ficticios). */
    sample: {
      name: 'FAN #1',
      username: 'Fan1',
      email: 'Fan1@JMV.club',
      serial: 'FAN-STD-00042-JD07',
      passLabel: 'Member pass',
      year: '2026',
    },
  },

  home: {
    marquee: ['Conectamos comunidad', 'Celebramos cada logro', 'Querido Jose Tour 2027'],
    feedHeading: 'Las novedades',
    membership: {
      titleLines: ['Donde la innovación', 'se une a la comunidad'],
      description:
        'Ser miembro abre la puerta a una red activa, historias y recursos compartidos para la comunidad maderista.',
      cards: [
        { title: 'Colabora', body: 'Encuentra personas con los mismos gustos musicales.' },
        { title: 'Crea', body: 'Publica tus historias y permite que los demas lo vean.', primary: true },
        { title: 'Comparte', body: 'Haz visible tu trabajo ante toda la red del club.' },
      ],
      ctaGuest: 'Súmate hoy',
      ctaMember: 'Publicar ahora',
    },
  },

  labels: {
    /** Etiqueta de la credencial digital. */
    credential: 'Credencial de miembro',
    /** Nombre del archivo PNG que se descarga desde el perfil. */
    credentialFile: 'credencial',
  },
} as const

/** Nombre completo del club, tal como se muestra en la interfaz. */
export const brandName = `${club.name}${club.nameAccent}`
