/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /** URL pública del sitio para canonical, Open Graph y sitemap. */
  readonly VITE_SITE_URL?: string
  /** Client ID público de Google OAuth (mismo que GOOGLE_CLIENT_ID del backend). */
  readonly VITE_GOOGLE_CLIENT_ID?: string
  /** URL de YouTube, video propio o imagen de fondo del hero. */
  readonly VITE_HERO_MEDIA_URL?: string
  /** "youtube", "video" o "image"; si se omite se detecta por la URL. */
  readonly VITE_HERO_MEDIA_TYPE?: string
  /** Segundo donde arranca el fragmento del hero (0 = inicio). */
  readonly VITE_HERO_VIDEO_START?: string
  /** Segundo donde termina el fragmento (0 = video completo). */
  readonly VITE_HERO_VIDEO_END?: string
  /** Imagen que se muestra mientras carga el video o si falla. */
  readonly VITE_HERO_POSTER_URL?: string
  /** Relación de aspecto del video (4/3, 16/9 o 1.4556); por defecto 16/9. */
  readonly VITE_HERO_VIDEO_ASPECT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
