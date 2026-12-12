# Fanclub Frontend

Cliente web del fanclub, construido con Vite, React, TypeScript y Tailwind CSS sobre el diseño Hub3 (tipografías Anton/DM Sans y paleta verde).

Consume la API en Go del repositorio [`vladhuar/Fanclub`](https://github.com/vladhuar/Fanclub).

## Stack

- Vite 5 + React 18 + TypeScript
- React Router 6
- Tailwind CSS 3 con tokens propios (`ink`, `panel`, `line`, `brand`, `paper`, `mute`) leídos de variables CSS
- `qrcode.react` para generar el QR de la credencial en el navegador

## Requisitos

- Node.js 20 o superior
- Acceso al backend (por defecto el desplegado en Northflank)

## Puesta en marcha

```bash
npm install
cp .env.example .env   # en PowerShell: Copy-Item .env.example .env
npm run dev            # http://localhost:5173
```

Scripts disponibles:

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo en el puerto 5173 |
| `npm run build` | Typecheck (`tsc --noEmit`) + build en `dist/` |
| `npm run preview` | Sirve el build localmente |

## Variables de entorno

Solo se exponen las variables con prefijo `VITE_`. Se leen en `src/config.ts`.

| Variable | Obligatoria | Descripción |
|---|---|---|
| `VITE_API_URL` | Sí | URL pública del backend, sin barra final |
| `VITE_HERO_MEDIA_URL` | No | URL de YouTube, video propio o imagen del hero |
| `VITE_HERO_MEDIA_TYPE` | No | `youtube`, `video` o `image`; si se omite se detecta por la URL |
| `VITE_HERO_VIDEO_START` | No | Segundo donde arranca el fragmento (0 = inicio) |
| `VITE_HERO_VIDEO_END` | No | Segundo donde termina el fragmento (0 = video completo) |
| `VITE_HERO_POSTER_URL` | No | Imagen de portada mientras carga el video o si falla |
| `VITE_HERO_VIDEO_ASPECT` | No | Relación de aspecto del video (`4/3`, `16/9`, `1.333`); por defecto 16/9 |

Sin `VITE_API_URL` la constante `API_URL` queda vacía y las peticiones apuntan al mismo origen que sirve la app.

## Personalización por club

Cada despliegue atiende a un solo club y comparte el mismo código. La identidad
visual y los textos estáticos se editan en `src/club.ts`:

| Campo | Contenido |
|---|---|
| `name`, `nameAccent`, `logoMark`, `slug` | Marca visible y prefijo de archivos descargados |
| `theme` | Paleta hex: `ink`, `panel`, `line`, `brand`, `paper`, `mute` |
| `hero` | Badge, título, subtítulo, llamadas a la acción, viñetas y credencial de muestra |
| `home` | Lema del marquee, encabezado del feed, sección de membresía y tarjetas |
| `labels` | Etiqueta de la credencial y nombre del archivo PNG |
| `tagline`, `description`, `email`, `socials` | Pie de página y contacto |

`src/theme.ts` convierte esos colores en variables CSS al arrancar y actualiza
`<title>` y `theme-color`. Tailwind mapea `ink`, `panel`, `line`, `brand`,
`paper` y `mute` a esas variables, así que cambiar la paleta repinta toda la
aplicación sin tocar componentes. La discografía sigue siendo independiente:
se edita `public/data/discography.json`.

## Rutas

| Ruta | Acceso | Contenido |
|---|---|---|
| `/` | Público | Hero animado, lema, últimas publicaciones y membresía |
| `/feed` | Público | Publicaciones con filtros `Recientes` y `Más gustadas` |
| `/publicaciones/:id` | Público | Ficha individual de una publicación con botón de compartir y SEO de artículo |
| `/discografia` | Público | Discografía estática cargada desde `public/data/discography.json` |
| `/audios` | Público | Biblioteca de audios con búsqueda, filtros y reproducción |
| `/en-vivo` | Público | Estación de YouTube con su chat en vivo |
| `/verificar/:token` | Público | Verificación del QR de una credencial |
| `/u/:username` | Público | Perfil público con nombre, `@username`, muro slam y solo sus publicaciones |
| `/login` | Público | Inicio de sesión con email o usuario |
| `/register` | Público | Registro con aprobación pendiente |
| `/crear` | Autenticado | Redirige a `/feed?compose=1`, que abre el modal de publicación |
| `/publicaciones/:id/editar` | Autor | Edición de una publicación propia |
| `/perfil` | Autenticado | Datos, edición de perfil, contraseña, credencial con QR y mi muro |
| `/admin` | Admin | Usuarios, aprobaciones, roles y credenciales |

El acceso se resuelve con `ProtectedRoute`; el rol se valida contra el backend, que es la autoridad final.

## Compartir publicaciones

Cada publicación del feed tiene un botón **Compartir** que arma un link directo a su ficha pública:

- Si el dispositivo tiene Web Share API (`navigator.share`), abre el sheet/share nativo (WhatsApp, Telegram, X, correo…).
- Si no está disponible, copia `https://josemaderovfans.website/publicaciones/{id}` al portapapeles.
- No exige sesión: el link sirve para compartir el contenido con cualquier visitante.

La ficha en `/publicaciones/:id` carga la publicación con `GET /posts/{id}` y reutiliza la `PostCard` (like, comentarios y visor de media), así que quien recibe el link ve el contexto completo. Si el post no existe o fue eliminado, la página muestra el error y permite reintentar.

> Requisito backend: `GET /posts/{id}` tiene que aceptar peticiones **públicas** (sin `Authorization`) para que un link directo funcione con visitantes anónimos. El frontend ya envía la petición sin token cuando no hay sesión.

### SEO de las publicaciones

La ficha es una página de tipo `article`: `useSeo` actualiza título, descripción, canonical, Open Graph (`og:type=article`, `og:url`, `og:image`, `og:description`) y Twitter Card con el contenido real del post, en vez del sitio general.

- El canonical apunta a `/publicaciones/:id`, así el contenido individual se indexa y se muestra como resultado propio en Google.
- El botón de compartir genera el mismo URL que el canonical, así el link que se comparte es el que se indexa.

## Hero animado

El hero acepta tres tipos de media, configurados en `.env`. Si no hay media o falla la carga, se muestra la animación CSS de respaldo.

### Club de artista: YouTube

Para contenido de artistas usá la **IFrame Player API oficial** de YouTube. No descargues ni rehostees el video: la reproducción ocurre en el reproductor de YouTube, silenciada, sin controles y en loop.

```bash
VITE_HERO_MEDIA_TYPE=youtube
VITE_HERO_MEDIA_URL=https://www.youtube.com/watch?v=Lsx-dckDa3c
VITE_HERO_VIDEO_START=30
VITE_HERO_VIDEO_END=90
VITE_HERO_POSTER_URL=https://i.ytimg.com/vi/Lsx-dckDa3c/maxresdefault.jpg
VITE_HERO_VIDEO_ASPECT=16/9
```

- Se aceptan `watch?v=`, `youtu.be/`, `embed/`, `shorts/` y `youtube-nocookie.com`.
- Si `VITE_HERO_VIDEO_END` es `0` o menor que `START`, se reproduce el video completo.
- El loop del fragmento se controla con JavaScript (`seekTo` + `getCurrentTime`), porque los parámetros `start`/`end`/`loop` de la URL no son exactos.
- Si el video no permite inserción (`101`/`150`), queda el poster y la aurora CSS.
- Una URL de YouTube se detecta automáticamente aunque `VITE_HERO_MEDIA_TYPE` diga `video`.
- `VITE_HERO_VIDEO_ASPECT` recorta el video en "cover" para que llene todo el hero sin barras negras; ajustalo a la relación real del video (por ejemplo, `4/3` o `1.4556`).

### Club sin contenido de artista: video propio

Los archivos van en `public/hero/` y se usan con ruta absoluta.

```bash
VITE_HERO_MEDIA_TYPE=video
VITE_HERO_MEDIA_URL=/hero/hero.webm
VITE_HERO_VIDEO_START=0
VITE_HERO_VIDEO_END=0
VITE_HERO_POSTER_URL=/hero/hero-poster.jpg
```

Se reproduce en loop, silenciado y con `playsInline`. Si definís `START` y `END`, el componente loopea solo ese fragmento; si `END` es `0`, reproduce el video completo.

### Imagen

```bash
VITE_HERO_MEDIA_TYPE=image
VITE_HERO_MEDIA_URL=/hero/hero.gif
```

Con `prefers-reduced-motion` no arranca ningún video: se muestra el poster o la imagen fija, y el parallax se desactiva.

## Apoyo al proyecto

La cabecera incluye **Apoyo**, que abre un modal sin cambiar de ruta. El contenido es estático y se edita en `public/data/support.json`; las imágenes opcionales van en `public/support/`. No requiere cambios en el backend ni volver a compilar.

```json
{
  "title": "Apoyo al proyecto",
  "intro": "Texto de presentación.",
  "blocks": [{ "title": "¿Para qué se usa?", "body": "Detalle del destino de los aportes." }],
  "qrs": [{ "label": "Aporte por link", "description": "Escaneá el QR.", "value": "https://ejemplo.com/apoyar" }],
  "links": [{ "label": "Contacto", "url": "mailto:hola@ejemplo.com", "description": "Escribinos." }]
}
```

- `qrs[].value` genera el QR en el navegador con `qrcode.react`, sin descargar imágenes.
- `qrs[].image` muestra una imagen propia (por ejemplo, el QR de un banco). Si hay `value`, tiene prioridad.
- Los links externos abren en otra pestaña; los `mailto:` se abren en el cliente de correo.
- Si el JSON falta o es inválido, el modal muestra el error y un botón **Reintentar**.

## Aviso de bienvenida

La primera visita del día abre un modal con el disclaimer del proyecto: de quién es, para quién es, de dónde salen los recursos y los términos de uso. Se muestra **una vez por navegador y por día** (guarda la fecha en `localStorage`) y se puede reabrir desde **Información** en el pie de página.

Todo el contenido vive en `public/data/welcome.json`, así que se puede editar sin tocar el backend:

```json
{
  "enabled": true,
  "badge": "Antes de entrar",
  "title": "Bienvenido a JMV Fans",
  "intro": "Texto de presentación.",
  "blocks": [{ "title": "Un proyecto de fans", "body": "Disclaimer, alcance y fuentes." }],
  "links": [{ "label": "Contacto", "url": "mailto:hola@ejemplo.com", "description": "Escribinos." }],
  "updated_at": "2026-11-30",
  "acceptLabel": "Entendido"
}
```

- `enabled: false` desactiva la apertura automática; el link **Información** sigue disponible.
- Si el JSON falta o falla, el sitio carga sin aviso y no bloquea la navegación.
- La fecha y la clave de `localStorage` (`hub3-welcome-date`) se controlan en `src/components/Layout.tsx`.

## Discografía

El contenido es estático: se edita `public/data/discography.json` y la página lo carga con `fetch` al entrar a `/discografia`. No requiere cambios en el backend; para verlo en producción hay que volver a publicar el sitio, porque el JSON se copia a `dist/data/` en cada build.

La página agrupa los lanzamientos en tres pestañas de sección, **Discografía**, **Singles** y **Otros**, y muestra una tira de pestañas con la portada de cada álbum. Al elegir una pestaña, la tarjeta cambia y el color de acento del lanzamiento tiñe la pestaña, el borde, el badge y la portada. La pestaña activa se refleja en la URL (`/discografia?album=<id>`), así se puede compartir.

Para agregar un álbum o playlist solo hace falta su URL pública de YouTube:

```json
{
  "releases": [
    { "youtubePlaylistUrl": "https://www.youtube.com/playlist?list=PLxxxxxxxxxxxxxxxx" }
  ]
}
```

El único campo necesario para que la tarjeta tenga reproductor es `youtubePlaylistUrl` (también se acepta un ID suelto o el antiguo `youtubePlaylistId`). Todo lo demás es opcional y la página aplica valores por defecto:

| Campo | Si se omite |
|---|---|
| `title` | Se muestra `Playlist N` |
| `type` | `Playlist` |
| `section` | Se deduce del `type`: `Single` va a Singles y el resto a Discografía. Usa `Otros` para recopilatorios, deluxes y material especial |
| `accent` | Color rotativo de la paleta del club |
| `cover` | Miniatura de YouTube del primer tema con ID; si no hay, degradado con iniciales |
| `year` | Se oculta el año |
| `description` | Se oculta el párrafo |
| `tracks` | Se oculta la lista de canciones |
| `updated_at` | Se oculta la línea de última actualización |

Si quieres la tarjeta completa, añade los campos que necesites. El reproductor usa una fachada: el reproductor de YouTube solo se carga al pulsar **Reproducir playlist**, y solo funciona con playlists públicas o no listadas que permitan la inserción.

### Pestañas y secciones

```json
{
  "id": "nuevo-album",
  "title": "Nuevo álbum",
  "section": "discografia",
  "type": "Álbum",
  "year": 2026,
  "accent": "#3ac279",
  "cover": "/data/covers/nuevo-album.jpg",
  "youtubePlaylistUrl": "https://www.youtube.com/playlist?list=PLxxxxxxxxxxxxxxxx",
  "tracks": []
}
```

- `section` acepta `discografia`, `singles` u `otros` (también `single`). Si se omite, un `type` que contenga “Single” va a Singles y el resto a Discografía.
- `accent` es el color de la pestaña activa y de la tarjeta; si falta, rota la paleta del club.
- `cover` es opcional. Si falta, se usa la miniatura de YouTube del primer tema con `youtubeVideoId`/`youtubeUrl`; si no hay, se dibuja un degradado con las iniciales.
- Las pestañas se navegan con clic, flechas izquierda/derecha, Home y End. La tarjeta conserva el reproductor y la lista de temas sin cambios.

### Playlist clicable y reproducción continua

Cuando un release tiene `youtubePlaylistUrl` y `tracks`, la tarjeta muestra el reproductor a la izquierda (50 % en desktop) y la lista a la derecha. Cada fila de tema funciona así:

- **Pulsa el título (o el espacio hasta el botón)** para reproducir ese tema dentro del sitio.
- El botón **▶ / ❚❚** inicia, pausa o reanuda; es el único lugar donde se pausa.
- Si defines `youtubeUrl` o `youtubeVideoId`, aparece un enlace **↗** al final de la fila para abrirlo en YouTube.

```json
{
  "title": "Nuevo álbum",
  "youtubePlaylistUrl": "https://www.youtube.com/playlist?list=PLxxxxxxxxxxxxxxxx",
  "tracks": [
    {
      "title": "Canción 1",
      "duration": "3:20",
      "youtubeUrl": "https://www.youtube.com/watch?v=VIDEO1&list=PLxxxxxxxxxxxxxxxx&index=1"
    },
    { "title": "Canción 2", "duration": "4:01", "youtubeVideoId": "VIDEO2", "featured": true },
    { "title": "Canción 3" }
  ]
}
```

- `youtubeUrl` acepta la URL completa que copias de YouTube; también se acepta un ID suelto en `youtubeVideoId`.
- Si un tema no tiene ID, no aparece el enlace **↗** y la reproducción usa la posición (`index=N`) dentro de la playlist. Para que los links y la reproducción sean exactos, añade el ID a todos los temas.
- `duration` y `featured` son opcionales.
- Para repetir con otro álbum, agrega otro objeto al array `releases`. No hay que tocar código.

El reproductor es **global**: al cambiar de ruta (Inicio, Feed, etc.) se convierte en una **card flotante en la esquina inferior derecha** y el audio sigue. Al volver a `/discografia` se acopla de nuevo a la tarjeta que está sonando. Solo suena una pista a la vez y la reproducción se corta si se recarga la página o se cierra la pestaña.

### Card flotante

Fuera de `/discografia` el reproductor se reduce a una card pequeña con la portada (miniatura del video), el título del tema, `Tema X de N` y solo tres botones: **anterior**, **reproducir/pausar** y **siguiente**. No hay temporal, volumen, aleatorio ni repetir.

- **Video desplegable**: por defecto solo suena el audio y la portada va encima del reproductor. Al pulsar la portada (la flecha ▲ indica que se puede desplegar), el video se abre como **dropup** justo encima de la card, con el mismo ancho que la card y los controles de YouTube. La flecha ▼ del panel lo vuelve a cerrar sin cortar el audio.
- En `/discografia` el video se ve dentro de la tarjeta, como siempre.
- Si el tema no permite inserción, la card muestra el error en lugar del título.

YouTube exige que su reproductor sea visible mientras suena el audio; ocultar el video es una decisión de diseño del sitio, no una función oficial de la API.

## En vivo

La ruta `/en-vivo` muestra un directo de YouTube junto con su chat en vivo. El contenido se edita en `public/data/live.json` y se lee en runtime: cambiar la URL no requiere volver a compilar.

```json
{
  "enabled": true,
  "videoUrl": "https://www.youtube.com/watch?v=VIDEO_ID",
  "title": "JOSE MADERO - STATION",
  "description": "Directo permanente y su chat en vivo de YouTube.",
  "chat": true,
  "schedule": "Transmisión 24/7",
  "offlineMessage": "Si no hay señal, abrí la transmisión en YouTube.",
  "updated_at": "2026-12-11"
}
```

- `videoUrl` acepta `watch?v=`, `youtu.be/`, `embed/`, `live/`, `shorts/`, un ID suelto o la variante `youtube-nocookie`. Si falta o no es válida, la página muestra `offlineMessage`.
- `chat: false` oculta el panel del chat y el video ocupa todo el ancho.
- El chat usa el iframe oficial `youtube.com/live_chat`, con `embed_domain` calculado desde el host de la página. Solo funciona en un **directo real con el chat habilitado**; un video grabado en loop o una playlist no tienen chat en vivo.
- El chat se carga solo al entrar a la página. La música global y el directo se excluyen: al iniciar uno se pausa el otro.
- El video del directo vive en un portal global (`LiveStationContext`) y no se desmonta al navegar: una vez iniciado sigue sonando en cualquier ruta. En `/en-vivo` se acopla al hueco del reproductor; fuera de ahí aparece una card mini **En vivo** abajo a la derecha con el video visible (16:9, mínimo 200 px de alto), pausa/play, un acceso para volver a la estación y un botón para cerrarla. El video y los controles nativos de YouTube siempre quedan visibles: no se tapan con miniaturas ni overlays.
- En `/en-vivo` el chat ocupa la columna derecha (video y chat lado a lado desde 768 px, apilados en móvil) y arranca ampliado. El botón **Chat flotante** (solo en escritorio), debajo del video, lo separa de la página y lo deja como card compacta abajo a la derecha; la columna del chat se mantiene reservada para que la card no tape el video. El botón **Acoplar chat** de la card lo devuelve a su columna.
- En el resto de rutas la card flotante del chat es **opcional**: el botón de burbuja de la cabecera la abre y la cierra, y navegar por sí solo no la muestra. Las cards flotantes se apilan de abajo hacia arriba: música, directo y chat. Si la card de música tiene el video abierto, las superiores suben por encima del dropup para no taparlo.
- El botón de chevron del chat alterna entre el alto compacto (~24 rem) y el ampliado (~34 rem). El compacto deja visible el campo de escritura: YouTube exige un mínimo de 320 px dentro del iframe y la card añade su cabecera. El alto es aproximado: la interfaz interna de YouTube decide cuántos mensajes entran.
- Desde la web no se pueden leer, enviar ni moderar mensajes: eso ocurre dentro del iframe de YouTube. El enlace **Abrir en YouTube** queda como respaldo, sobre todo en móvil.

## Panel de administración

- `/admin` lista usuarios y credenciales con **paginación y búsqueda server-side**: cada cambio de texto o de filtro consulta `GET /users` o `GET /credentials` con `q`, `status`, `limit` y `offset`.
- Los usuarios muestran tarjetas con totales globales (`counts`) provistos por el backend; aprobar, desactivar o cambiar un rol recarga la página actual y los totales.
- **Restablecer clave** genera una contraseña temporal de 12 caracteres, la muestra una sola vez y revoca las sesiones del usuario. Respeta la jerarquía: un admin solo gestiona `member`/`staff` y no puede restablecer su propia cuenta.
- Al emitir una credencial, los candidatos se piden a `GET /users?status=active&credential=none`, así que el formulario no depende de descargar todos los usuarios.
- Cada credencial ya trae `user_name`, `user_username` y `user_avatar_url`; el panel no necesita cruzar listas en el navegador.
- El nivel (`Standard`, `VIP` o `Founder`) se puede cambiar desde cada credencial con el selector **Nivel** y el botón **Aplicar**. El serial se mantiene y el diseño de la tarjeta cambia al recargar el perfil.

## Credencial y QR

- `GET /credentials/me/qr` devuelve el serial y el token de la credencial propia.
- El QR se genera localmente con `qrcode.react` y apunta a `{QR_BASE_URL}/verificar/{token}`; esa base la define el backend con la variable `QR_BASE_URL`.
- `/verificar/:token` consulta `GET /credentials/verify/{token}` y muestra si la credencial es válida.
- La credencial se puede descargar como **dos PNG** (frente y reverso) de `1011 × 638 px` a 300 DPI, equivalentes a `85.6 × 53.98 mm` (tamaño cédula / tarjeta). El botón **Descargar** agrupa las opciones: ambas caras, solo frente o solo reverso.
- La impresión usa hoja carta y respeta ese tamaño real. El botón **Imprimir** ofrece **ambas caras en 1 hoja** (lado a lado, para recortar) o **una cara por hoja** (para imprimir a doble faz desde el diálogo del navegador).
- El nivel de una credencial ya emitida se puede cambiar desde el panel admin (`Standard`, `VIP` o `Founder`). El serial se conserva para no invalidar credenciales impresas ni el QR.

## Perfiles, edición y media

- Publicar ya no es una página ni una pestaña del menú: el formulario con vista previa se abre en un **modal** sobre el feed. `Publicar` en el feed y en los demás accesos de la web abren `/feed?compose=1`; `/crear` redirige ahí por compatibilidad.
- Los autores pueden editar o eliminar sus propias publicaciones desde el menú `⋯` de cada tarjeta.
- Los admins y superadmins solo pueden eliminar publicaciones ajenas, no editarlas.
- El avatar del perfil se configura pegando una URL pública (por ejemplo DiceBear o Gravatar); no hay subida de archivos.
- Las imágenes del feed se abren en un visor modal y se cierran con Escape, con el botón o al hacer clic fuera.

## Muro slam

Cada miembro tiene un muro público de firmas dentro de `/u/:username`, y una vista **Mi muro** en `/perfil`. Un miembro activo deja **una sola firma por muro**: un mensaje de hasta 500 caracteres, una canción opcional de hasta 120, **una imagen** y **un video de YouTube**. Puede editarla o eliminarla cuando quiera.

- El formulario para firmar se abre en un **modal** (`WallSignatureModal`) con preview de imagen y del video.
- La imagen se comprime en el navegador antes de subirse (`lib/imageCompress.ts`: máx. 1600 px, WebP/JPG calidad 0.85). Si el resultado no es más liviano, se sube el original.
- La media se renderiza con `MediaGallery`, el mismo componente que usan las publicaciones, en variante `compact` para que la imagen no domine la firma.
- El dueño elige quién puede firmar en **Mi muro**: todos los miembros, solo invitados (`@username`) o muro cerrado. La restricción afecta solo a firmar; leer el muro sigue siendo público.
- El dueño del muro y los administradores pueden ocultar o eliminar firmas. Las ocultas solo las ven ellos, con la etiqueta **Oculta**.
- Los administradores moderan, pero no saltan una restricción de firma.
- Las firmas de usuarios inactivos no se muestran.
- El visitante anónimo lee el muro y ve un enlace para iniciar sesión; el dueño no puede firmar su propio muro.
- `GET /wall/{username}` es público. Firmar, editar, moderar y ajustar el muro requieren sesión.
- El muro pagina de a **20 firmas** (`WALL_PAGE_SIZE`) con `limit`/`offset`; el pie muestra el progreso, la página actual y carga la siguiente tanda.
- Los enlaces con `#firma-{id}` resaltan la firma correspondiente y hacen scroll hasta ella.
- React Query refresca el muro al firmar, editar, ocultar o eliminar. La clave incluye la sesión porque `signed_by_me`, `can_manage`, `can_sign` y las firmas ocultas cambian según quién mira.

## Banderas de funcionalidad

`public/data/features.json` se lee en runtime, así se puede activar o apagar una sección sin recompilar:

```json
{
  "wall": "admins",
  "notifications": false
}
```

| Valor | Efecto |
|---|---|
| `true` | Visible para todos |
| `"admins"` | Visible solo para `admin` y `superadmin` |
| `false` o ausente | Oculta |

Si el JSON falta, falla o es inválido, todas las banderas quedan apagadas. El archivo se copia a `dist/data/features.json` en cada build, y `_headers` fuerza su revalidación.

> El muro se publica con `"wall": "admins"` para probarlo en producción con cuentas administradoras. Cuando esté validado, se cambia a `true` y se publica de nuevo el archivo.

## Despliegue

1. Configurar `VITE_API_URL` con el dominio del backend en el panel del hosting (Vercel, Netlify, Cloudflare Pages, etc.). En Cloudflare Pages va en **Environment variables** de Production y Preview; Vite la incrusta en el build, así que cambiarla requiere redeploy.
2. Publicar el resultado de `npm run build` (`dist/`). El repo incluye `.nvmrc` con Node 22.
3. El SPA fallback ya viene en `public/_redirects` (`/* /index.html 200`): así `/feed`, `/discografia`, `/verificar/:token`, `/u/:username`, `/publicaciones/:id/editar`, `/admin` y `/perfil` funcionan al recargar o entrar directo.
4. `public/_headers` cachea los assets con hash y fuerza la revalidación de `/data/*.json`.
5. `public/data/features.json` controla las secciones en runtime. El primer deploy del muro usa `"wall": "admins"`; para abrirlo a toda la comunidad, cambialo a `true` y volvé a publicar el archivo.
6. Agregar el dominio del frontend a `CORS_ALLOWED_ORIGINS` y a `QR_BASE_URL` en el backend, y a la política CORS del bucket R2 (`PUT` y `Content-Type`) para que funcionen las subidas firmadas. Para compartir el archivo de audio desde el navegador (Web Share API nivel 2), la política del bucket también debe permitir `GET` sobre las URLs firmadas.
7. Si el hero usa YouTube o un video propio, configurá también las variables `VITE_HERO_*` en el mismo panel. Sin ellas se muestra la animación CSS de respaldo.

## Estructura

```
src/
├── auth/         # Contexto de sesión y refresh automático
├── components/   # Layout, hero, tarjetas, muro slam, discografía, comentarios y UI compartida
├── lib/          # Cliente HTTP, discografía, formato y países
└── pages/        # Inicio, feed, discografía, verificación, login, registro, perfil y admin
public/
├── data/         # JSON estático de la discografía, Apoyo, aviso de bienvenida, banderas y directo
└── hero/         # Media opcional del hero
```
