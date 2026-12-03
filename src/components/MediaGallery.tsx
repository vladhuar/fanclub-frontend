import type { PostMedia } from '../types'

/**
 * Elemento de media compartido por publicaciones y firmas del muro.
 * `compact` reduce las imágenes para que una firma no domine el perfil.
 */
function MediaItem({
  item,
  onOpen,
  compact,
}: {
  item: PostMedia
  onOpen: (src: string) => void
  compact: boolean
}) {
  if (item.kind === 'video') {
    // YouTube y Vimeo se muestran con el embed canónico que construye el backend.
    if (item.embed_url) {
      return (
        <div
          className={`aspect-video overflow-hidden rounded-xl border border-line bg-ink ${
            compact ? 'max-w-lg' : 'w-full'
          }`}
        >
          <iframe
            src={item.embed_url}
            title="Video de la publicación"
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )
    }
    return (
      <div
        className={`aspect-video overflow-hidden rounded-xl border border-line bg-ink ${
          compact ? 'max-w-lg' : 'w-full'
        }`}
      >
        <video
          controls
          playsInline
          preload="metadata"
          src={item.url}
          className="h-full w-full object-contain"
        >
          Tu navegador no puede reproducir este video.
        </video>
      </div>
    )
  }

  const src = item.thumbnail_url ?? item.url

  return (
    <button
      type="button"
      onClick={() => onOpen(src)}
      aria-label="Ampliar imagen"
      className="group block h-full w-full cursor-zoom-in overflow-hidden rounded-xl border border-line bg-ink"
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </button>
  )
}

/**
 * Galería de media. Usa `cover` como portada si no hay lista de media.
 * En modo compacto la imagen se limita a una altura menor y el video a un
 * ancho legible dentro de la tarjeta.
 */
export function MediaGallery({
  media,
  cover,
  onOpen,
  compact = false,
}: {
  media?: PostMedia[] | null
  cover?: string | null
  onOpen: (src: string) => void
  compact?: boolean
}) {
  const items: PostMedia[] =
    media && media.length > 0
      ? media
      : cover
        ? [{ kind: 'image', provider: 'legacy', url: cover }]
        : []

  if (items.length === 0) return null

  // Los videos siempre ocupan todo el ancho: en una columna de la galería
  // quedan demasiado pequeños en móvil y el reproductor no se puede usar.
  const videos = items.filter((item) => item.kind === 'video')
  const images = items.filter((item) => item.kind !== 'video')

  const singleImageClass = compact
    ? 'h-40 w-full overflow-hidden rounded-xl border border-line bg-ink sm:h-48'
    : 'aspect-[16/10] w-full overflow-hidden rounded-xl border border-line bg-ink'

  return (
    <div className={`space-y-1.5 ${compact ? 'mt-3' : 'mt-5'}`}>
      {videos.map((item, index) => (
        <MediaItem
          key={`${item.url}-video-${index}`}
          item={item}
          onOpen={onOpen}
          compact={compact}
        />
      ))}

      {images.length === 1 && (
        <div className={singleImageClass}>
          <MediaItem item={images[0]} onOpen={onOpen} compact={compact} />
        </div>
      )}

      {images.length > 1 && (
        <div
          className={`grid gap-1.5 ${
            images.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
          }`}
        >
          {images.map((item, index) => (
            <div key={`${item.url}-${index}`} className="aspect-square overflow-hidden">
              <MediaItem item={item} onOpen={onOpen} compact={compact} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
