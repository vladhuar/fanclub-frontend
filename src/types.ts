// Tipos que reflejan los DTOs JSON del backend Go.

export interface AuthorSummary {
  id: string
  username: string
  name: string
  avatar_url?: string | null
}

export interface UserPublic {
  id: string
  username: string
  name: string
  avatar_url?: string | null
  country?: string | null
  city?: string | null
  role: string
  created_at: string
}

/** GET /users/me devuelve el usuario completo (incluye email y estado). */
export interface SessionUser extends UserPublic {
  email?: string
  phone?: string
  active?: boolean
}

export interface AuthResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  user: SessionUser
}

export interface PendingRegistrationResponse {
  message: string
  status: 'pending'
  user: UserPublic
}

export interface RegisterPayload {
  username: string
  name: string
  email: string
  phone: string
  country: string
  city: string
  password_hash: string
}

export type MediaKind = 'image' | 'video'

export interface PostMedia {
  kind: MediaKind
  provider: string
  url: string
  embed_url?: string
  thumbnail_url?: string
  width?: number
  height?: number
}

export interface Post {
  id: number
  title: string
  content: string
  image_url?: string | null
  likes_count: number
  comments_count: number
  liked_by_me: boolean
  created_at: string
  author: AuthorSummary
  media?: PostMedia[] | null
}

export interface Pagination {
  limit: number
  offset: number
  total: number
}

export interface PostListResponse {
  data: Post[] | null
  pagination: Pagination
}

export interface MediaInput {
  kind: MediaKind
  url: string
}

export interface CreatePostPayload {
  title: string
  content: string
  media?: MediaInput[]
}

/** PUT /posts/{id}. Si se omite `media`, el backend conserva la actual. */
export interface UpdatePostPayload {
  title: string
  content: string
  media?: MediaInput[]
  image_url?: string | null
}

/** PUT /users/me acepta los campos editables del perfil propio. */
export interface UpdateProfilePayload {
  username: string
  name: string
  phone: string
  country: string
  city: string
  avatar_url?: string | null
}

export interface UpdateProfileResponse {
  message: string
  user: SessionUser
}

export interface LikeResponse {
  post_id: number
  likes_count: number
  liked: boolean
}

export interface PresignResponse {
  upload_url: string
  public_url: string
  key: string
  expires_at: string
  headers: Record<string, string>
}

export type FeedSort = 'recent' | 'likes'

/** Roles reconocidos por el backend. */
export type UserRole = 'member' | 'staff' | 'admin' | 'superadmin'

/** GET /users devuelve el usuario completo, incluido estado y contacto. */
export interface AdminUser extends UserPublic {
  email: string
  phone?: string
  active: boolean
  role: UserRole
  approved_at?: string | null
  approved_by?: string | null
}

/** Totales del panel admin, independientes de la página solicitada. */
export interface UserCounts {
  pending: number
  active: number
  total: number
}

/** Filtros aceptados por GET /users. */
export interface UserListParams {
  q?: string
  status?: 'all' | 'active' | 'pending'
  /** Solo cuentas activas que todavía no tienen credencial. */
  credential?: 'none'
  limit?: number
  offset?: number
}

export interface UserListResponse {
  data: AdminUser[] | null
  pagination: Pagination
  counts: UserCounts
}

export interface UserUpdateResponse {
  message: string
  user: AdminUser
}

/** Respuesta de POST /users/{id}/password-reset (solo admin). */
export interface ResetPasswordResponse {
  message: string
  /** Clave temporal en claro. Se muestra una vez al operador. */
  temporary_password: string
}

/** Niveles de credencial aceptados por el backend. */
export type CredentialTier = 'Standard' | 'VIP' | 'Founder'

/** Respuesta de /credentials/me/qr y /credentials/{id}/qr. */
export interface QRTokenResponse {
  serial_number: string
  token: string
  qr_url: string
  /** Nivel de la credencial; el frontend lo usa para elegir el diseño. */
  tier?: string
  /** Frase que se imprime en el reverso. */
  favorite_quote?: string | null
}

/** Credencial tal como la devuelve GET /credentials. */
export interface Credential {
  id: string
  user_id: string
  serial_number: string
  tier: string
  avatar_url?: string | null
  favorite_quote?: string | null
  is_active: boolean
  issued_at: string
  /** Datos del dueño incluidos por el backend en el listado admin. */
  user_name?: string
  user_username?: string
  user_avatar_url?: string | null
}

/** Filtros aceptados por GET /credentials. */
export interface CredentialListParams {
  q?: string
  status?: 'all' | 'active' | 'inactive'
  user_id?: string
  limit?: number
  offset?: number
}

export interface CredentialListResponse {
  data: Credential[] | null
  pagination: Pagination
}

export interface CreateCredentialPayload {
  user_id: string
  tier: CredentialTier
}

/** Respuesta de GET /credentials/verify/{token}. */
export interface CredentialVerification {
  valid: boolean
  verified_at?: string
  profile?: {
    serial_number: string
    username: string
    name: string
    tier: string
    avatar_url?: string | null
    favorite_quote?: string | null
    issued_at: string
    joined_at: string
  }
}

export interface Comment {
  id: number
  post_id: number
  parent_id?: number | null
  body: string
  created_at: string
  author: AuthorSummary
  replies?: Comment[] | null
  replies_total: number
  replies_has_more: boolean
}

export interface CommentListResponse {
  post_id: number
  total: number
  pagination: Pagination
  comments: Comment[] | null
}

export interface CommentRepliesResponse {
  post_id: number
  parent_id: number
  total: number
  pagination: Pagination
  replies: Comment[] | null
}

export interface CreateCommentPayload {
  body: string
  parent_id?: number | null
}

export interface UpdateCommentResponse {
  message: string
  comment: Comment
}

/** Modo de firma configurado por el dueño del libro. */
export type WallSignMode = 'everyone' | 'invited' | 'closed'

/** Firma del libro de huellas de un miembro. */
export interface WallSignature {
  id: number
  body: string
  favorite_song?: string | null
  hidden: boolean
  created_at: string
  updated_at: string
  author: AuthorSummary
  media: PostMedia[]
}

/** GET /wall/{username}. */
export interface WallListResponse {
  owner: UserPublic
  total: number
  pagination: Pagination
  sign_mode: WallSignMode
  signed_by_me: boolean
  can_manage: boolean
  can_sign: boolean
  signatures: WallSignature[] | null
}

/** Cuerpo de POST y PUT /wall. `favorite_song` y `media` son opcionales. */
export interface WallSignaturePayload {
  body: string
  favorite_song?: string
  media?: MediaInput[]
}

/** GET y PUT /wall/{username}/settings. Solo para el dueño del libro. */
export interface WallSettingsResponse {
  sign_mode: WallSignMode
  invited: AuthorSummary[]
}

/** Tipos de aviso que entrega la campana de notificaciones. */
export type NotificationKind = 'wall_signature' | 'wall_invite'

/** Aviso interno del usuario autenticado. */
export interface AppNotification {
  id: number
  kind: NotificationKind
  /** Quien firmó o invitó. Puede faltar si la cuenta ya no está activa. */
  actor?: AuthorSummary | null
  /** Perfil del libro al que lleva el aviso. */
  wall_username: string
  signature_id?: number | null
  read: boolean
  created_at: string
  /** Enlace interno ya armado por el backend. */
  url: string
}

/** GET /notifications. */
export interface NotificationListResponse {
  data: AppNotification[] | null
  pagination: Pagination
  unread_count: number
}

/** GET /notifications/unread-count. */
export interface UnreadNotificationCountResponse {
  count: number
}

/* ---------------------------------------------------------- biblioteca de audio */

export type AudioSort = 'reproducciones' | 'salidas' | 'recientes'
export type AudioStatus = 'activo' | 'inactivo' | 'eliminado'

/** Categoría para filtrar la biblioteca de audios. */
export interface AudioCategory {
  id: number
  nombre: string
}

/** Sonido tal como lo devuelve GET /audio/sonidos. */
export interface AudioSound {
  id: number
  /** Solo presente en las lecturas de administración. */
  url?: string
  nombre: string
  descripcion?: string | null
  formato?: string | null
  duracion_seg?: number | null
  tamano_bytes?: number | null
  categoria_id?: number | null
  reproducciones: number
  salidas: number
  estado: AudioStatus
  creado_en: string
  actualizado_en: string
}

/** URL temporal para reproducir o descargar un audio. */
export interface AudioReadURL {
  url: string
  expires_at?: string
  /** true si la URL fue firmada y vence; false si es la URL original. */
  signed: boolean
}

/** Cuerpo de POST /audio/sonidos y base del PUT. */
export interface AudioSoundInput {
  url: string
  nombre: string
  descripcion?: string | null
  formato?: string | null
  duracion_seg?: number | null
  tamano_bytes?: number | null
  categoria_id?: number | null
}

/** PUT /audio/sonidos/{id}: permite cambiar el estado. */
export interface UpdateAudioSoundInput extends AudioSoundInput {
  estado?: AudioStatus
}

/** Filtros aceptados por GET /audio/sonidos. */
export interface AudioListParams {
  q?: string
  categoria?: number
  orden?: AudioSort
  /** "todos" solo está disponible para admin/superadmin. */
  estado?: AudioStatus | 'todos'
  limite?: number
  offset?: number
}
