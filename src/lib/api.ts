import { API_URL, TOKEN_STORAGE_KEY } from '../config'
import type {
  AdminUser,
  AudioCategory,
  AudioListParams,
  AudioReadURL,
  AudioSound,
  AudioSoundInput,
  AuthResponse,
  Comment,
  CommentListResponse,
  CommentRepliesResponse,
  CreateCommentPayload,
  CreateCredentialPayload,
  CreatePostPayload,
  Credential,
  CredentialListParams,
  CredentialListResponse,
  CredentialTier,
  CredentialVerification,
  FeedSort,
  LikeResponse,
  NotificationListResponse,
  PendingRegistrationResponse,
  Post,
  PostListResponse,
  PresignResponse,
  QRTokenResponse,
  RegisterPayload,
  ResetPasswordResponse,
  SessionUser,
  UpdateCommentResponse,
  UpdatePostPayload,
  UpdateAudioSoundInput,
  UpdateProfilePayload,
  UpdateProfileResponse,
  UnreadNotificationCountResponse,
  UserListParams,
  UserListResponse,
  UserPublic,
  UserRole,
  UserUpdateResponse,
  WallListResponse,
  WallSettingsResponse,
  WallSignature,
  WallSignaturePayload,
  WallSignMode,
} from '../types'

/** Error HTTP con el mensaje devuelto por el backend. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface StoredTokens {
  access_token: string
  refresh_token: string
  expires_at: number
}

type SessionListener = (tokens: StoredTokens | null) => void

const listeners = new Set<SessionListener>()

// El estado de sesión vive en memoria y se refleja en localStorage.
let currentTokens: StoredTokens | null = readStoredTokens()
let refreshPromise: Promise<StoredTokens> | null = null

function readStoredTokens(): StoredTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredTokens>
    if (!parsed.access_token || !parsed.refresh_token) return null
    return {
      access_token: parsed.access_token,
      refresh_token: parsed.refresh_token,
      expires_at: typeof parsed.expires_at === 'number' ? parsed.expires_at : 0,
    }
  } catch {
    return null
  }
}

function persistTokens(tokens: StoredTokens | null): void {
  currentTokens = tokens
  try {
    if (tokens) localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens))
    else localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // localStorage puede fallar en modo privado; la sesión sigue en memoria.
  }
  listeners.forEach((listener) => listener(tokens))
}

/** Devuelve la sesión actual o null. */
export function getTokens(): StoredTokens | null {
  return currentTokens
}

/** Borra la sesión local sin llamar al backend. */
export function clearTokens(): void {
  persistTokens(null)
}

/** Permite a AuthContext reaccionar a refresh/expiración. */
export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function storeAuthResponse(auth: AuthResponse): StoredTokens {
  const tokens: StoredTokens = {
    access_token: auth.access_token,
    refresh_token: auth.refresh_token,
    expires_at: Date.now() + auth.expires_in * 1000,
  }
  persistTokens(tokens)
  return tokens
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (typeof record.error === 'string' && record.error) return record.error
    if (typeof record.message === 'string' && record.message) return record.message
  }
  if (typeof data === 'string' && data) return data
  return `Error ${status} al comunicarse con el servidor`
}

async function performRefresh(): Promise<StoredTokens> {
  const refreshToken = currentTokens?.refresh_token
  if (!refreshToken) {
    persistTokens(null)
    throw new ApiError(401, 'Tu sesión expiró. Inicia sesión de nuevo.')
  }

  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  }).catch(() => {
    throw new ApiError(
      0,
      'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    )
  })
  const data = await parseBody(response)
  if (!response.ok) {
    persistTokens(null)
    throw new ApiError(response.status, errorMessage(data, response.status))
  }
  return storeAuthResponse(data as AuthResponse)
}

function refreshTokens(): Promise<StoredTokens> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

interface RequestOptions {
  method?: string
  body?: unknown
  auth?: boolean
  retried?: boolean
  /** Evita la caché del navegador en lecturas que la administración necesita frescas. */
  noStore?: boolean
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false, noStore = false } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  if (auth && currentTokens) {
    headers.Authorization = `Bearer ${currentTokens.access_token}`
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    // El feed anónimo se cachea como `public` sin `Vary: Authorization`.
    // Sin esto, el navegador puede reutilizar esa copia (con liked_by_me=false)
    // para una petición autenticada a la misma URL.
    cache: auth || noStore ? 'no-store' : 'default',
  }).catch(() => {
    throw new ApiError(
      0,
      'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    )
  })

  // Si el access token expiró, se renueva una sola vez y se reintenta.
  if (response.status === 401 && auth && !options.retried && currentTokens?.refresh_token) {
    await refreshTokens()
    return request<T>(path, { ...options, retried: true })
  }

  const data = await parseBody(response)
  if (!response.ok) {
    throw new ApiError(response.status, errorMessage(data, response.status))
  }
  return data as T
}

/** El backend envuelve las mutaciones de credencial en `{ credential }`. */
type CredentialMutationResponse = Credential | { credential?: Credential | null }

function unwrapCredential(response: CredentialMutationResponse): Credential {
  if (response && typeof response === 'object' && 'credential' in response) {
    if (!response.credential) throw new ApiError(500, 'El servidor no devolvió la credencial.')
    return response.credential
  }
  return response as Credential
}

export const api = {
  async login(identifier: string, password: string): Promise<AuthResponse> {
    const auth = await request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    })
    storeAuthResponse(auth)
    return auth
  },

  /**
   * Inicia sesión con el ID token que entrega Google Identity Services.
   * Devuelve tokens si la cuenta está activa o el aviso `pending` si es nueva.
   */
  async googleLogin(idToken: string): Promise<AuthResponse | PendingRegistrationResponse> {
    const result = await request<AuthResponse | PendingRegistrationResponse>('/auth/google', {
      method: 'POST',
      body: { id_token: idToken },
    })
    if ('access_token' in result) storeAuthResponse(result)
    return result
  },

  register(payload: RegisterPayload): Promise<PendingRegistrationResponse> {
    return request<PendingRegistrationResponse>('/auth/register', {
      method: 'POST',
      body: payload,
    })
  },

  logout(refreshToken: string): Promise<{ message: string }> {
    return request<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: { refresh_token: refreshToken },
    })
  },

  me(): Promise<SessionUser> {
    return request<SessionUser>('/users/me', { auth: true })
  },

  listPosts(
    sort: FeedSort,
    limit: number,
    offset: number,
    authorId?: string,
  ): Promise<PostListResponse> {
    const params = new URLSearchParams({
      sort,
      limit: String(limit),
      offset: String(offset),
    })
    if (authorId) params.set('author_id', authorId)
    // auth: true envía el token si existe para recibir liked_by_me.
    // El endpoint es público, así que sin sesión sigue funcionando.
    return request<PostListResponse>(`/posts?${params.toString()}`, { auth: true })
  },

  getPost(id: number): Promise<Post> {
    return request<Post>(`/posts/${id}`, { auth: true })
  },

  createPost(payload: CreatePostPayload): Promise<Post> {
    return request<Post>('/posts', { method: 'POST', body: payload, auth: true })
  },

  updatePost(id: number, payload: UpdatePostPayload): Promise<Post> {
    return request<Post>(`/posts/${id}`, { method: 'PUT', body: payload, auth: true })
  },

  deletePost(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/posts/${id}`, { method: 'DELETE', auth: true })
  },

  getPublicUserByUsername(username: string): Promise<UserPublic> {
    return request<UserPublic>(`/users/by-username/${encodeURIComponent(username)}`)
  },

  updateProfile(payload: UpdateProfilePayload): Promise<UpdateProfileResponse> {
    return request<UpdateProfileResponse>('/users/me', {
      method: 'PUT',
      body: payload,
      auth: true,
    })
  },

  changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return request<{ message: string }>('/users/me/password', {
      method: 'PATCH',
      body: { current_password: currentPassword, new_password: newPassword },
      auth: true,
    })
  },

  likePost(postID: number): Promise<LikeResponse> {
    return request<LikeResponse>(`/posts/${postID}/likes`, { method: 'POST', auth: true })
  },

  unlikePost(postID: number): Promise<LikeResponse> {
    return request<LikeResponse>(`/posts/${postID}/likes`, { method: 'DELETE', auth: true })
  },

  listPostLikers(postID: number): Promise<LikeResponse & { users: unknown[] }> {
    return request<LikeResponse & { users: unknown[] }>(`/posts/${postID}/likes`)
  },

  presignUpload(
    contentType: string,
    filename: string,
    scope?: 'posts' | 'wall' | 'audio',
  ): Promise<PresignResponse> {
    return request<PresignResponse>('/uploads/presign', {
      method: 'POST',
      body: { content_type: contentType, filename, ...(scope ? { scope } : {}) },
      auth: true,
    })
  },

  myQR(): Promise<QRTokenResponse> {
    return request<QRTokenResponse>('/credentials/me/qr', { auth: true })
  },

  updateMyQuote(
    favoriteQuote: string | null,
  ): Promise<{ message: string; favorite_quote: string | null }> {
    return request<{ message: string; favorite_quote: string | null }>('/credentials/me/quote', {
      method: 'PATCH',
      body: { favorite_quote: favoriteQuote },
      auth: true,
    })
  },

  listCredentials(params: CredentialListParams = {}): Promise<CredentialListResponse> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.status) query.set('status', params.status)
    if (params.user_id) query.set('user_id', params.user_id)
    if (params.limit) query.set('limit', String(params.limit))
    if (params.offset) query.set('offset', String(params.offset))
    const suffix = query.toString()
    return request<CredentialListResponse>(`/credentials${suffix ? `?${suffix}` : ''}`, {
      auth: true,
    })
  },

  createCredential(payload: CreateCredentialPayload): Promise<Credential> {
    return request<Credential>('/credentials', { method: 'POST', body: payload, auth: true })
  },

  setCredentialActive(id: string, isActive: boolean): Promise<Credential> {
    return request<CredentialMutationResponse>(`/credentials/${id}`, {
      method: 'PATCH',
      body: { is_active: isActive },
      auth: true,
    }).then(unwrapCredential)
  },

  setCredentialTier(id: string, tier: CredentialTier): Promise<Credential> {
    return request<CredentialMutationResponse>(`/credentials/${id}`, {
      method: 'PATCH',
      body: { tier },
      auth: true,
    }).then(unwrapCredential)
  },

  credentialQR(id: string): Promise<QRTokenResponse> {
    return request<QRTokenResponse>(`/credentials/${id}/qr`, { auth: true })
  },

  rotateCredentialQR(id: string): Promise<QRTokenResponse> {
    return request<QRTokenResponse>(`/credentials/${id}/rotate-qr`, {
      method: 'POST',
      auth: true,
    })
  },

  verifyCredential(token: string): Promise<CredentialVerification> {
    return request<CredentialVerification>(`/credentials/verify/${encodeURIComponent(token)}`)
  },

  listUsers(params: UserListParams = {}): Promise<UserListResponse> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.status) query.set('status', params.status)
    if (params.credential) query.set('credential', params.credential)
    if (params.limit) query.set('limit', String(params.limit))
    if (params.offset) query.set('offset', String(params.offset))
    const suffix = query.toString()
    return request<UserListResponse>(`/users${suffix ? `?${suffix}` : ''}`, { auth: true })
  },

  setUserActive(id: string, active: boolean): Promise<UserUpdateResponse> {
    return request<UserUpdateResponse>(`/users/${id}`, {
      method: 'PATCH',
      body: { active },
      auth: true,
    })
  },

  setUserRole(id: string, role: UserRole): Promise<UserUpdateResponse> {
    return request<UserUpdateResponse>(`/users/${id}/role`, {
      method: 'PATCH',
      body: { role },
      auth: true,
    })
  },

  /** Genera una contraseña temporal y revoca las sesiones del usuario. */
  resetUserPassword(id: string): Promise<ResetPasswordResponse> {
    return request<ResetPasswordResponse>(`/users/${id}/password-reset`, {
      method: 'POST',
      auth: true,
    })
  },

  listComments(
    postID: number,
    limit = 10,
    offset = 0,
    repliesLimit = 2,
  ): Promise<CommentListResponse> {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
      replies_limit: String(repliesLimit),
    })
    return request<CommentListResponse>(`/posts/${postID}/comments?${params.toString()}`)
  },

  createComment(postID: number, payload: CreateCommentPayload): Promise<Comment> {
    return request<Comment>(`/posts/${postID}/comments`, {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },

  listCommentReplies(
    postID: number,
    commentID: number,
    limit = 50,
    offset = 0,
  ): Promise<CommentRepliesResponse> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    return request<CommentRepliesResponse>(
      `/posts/${postID}/comments/${commentID}/replies?${params.toString()}`,
    )
  },

  updateComment(postID: number, commentID: number, body: string): Promise<UpdateCommentResponse> {
    return request<UpdateCommentResponse>(`/posts/${postID}/comments/${commentID}`, {
      method: 'PUT',
      body: { body },
      auth: true,
    })
  },

  deleteComment(postID: number, commentID: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/posts/${postID}/comments/${commentID}`, {
      method: 'DELETE',
      auth: true,
    })
  },

  /** Libro de huellas: lista paginada de firmas visibles del perfil. */
  listWall(username: string, limit = 20, offset = 0): Promise<WallListResponse> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    // auth: true envía el token si existe para recibir signed_by_me, can_manage
    // y las firmas ocultas del dueño o de un moderador.
    return request<WallListResponse>(`/wall/${encodeURIComponent(username)}?${params.toString()}`, {
      auth: true,
    })
  },

  createWallSignature(username: string, payload: WallSignaturePayload): Promise<WallSignature> {
    return request<WallSignature>(`/wall/${encodeURIComponent(username)}`, {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },

  updateWallSignature(id: number, payload: WallSignaturePayload): Promise<WallSignature> {
    return request<WallSignature>(`/wall/signatures/${id}`, {
      method: 'PUT',
      body: payload,
      auth: true,
    })
  },

  setWallSignatureHidden(id: number, hidden: boolean): Promise<WallSignature> {
    return request<WallSignature>(`/wall/signatures/${id}`, {
      method: 'PATCH',
      body: { hidden },
      auth: true,
    })
  },

  deleteWallSignature(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/wall/signatures/${id}`, {
      method: 'DELETE',
      auth: true,
    })
  },

  /** Ajustes del libro propio: modo de firma e invitados. */
  getWallSettings(username: string): Promise<WallSettingsResponse> {
    return request<WallSettingsResponse>(`/wall/${encodeURIComponent(username)}/settings`, {
      auth: true,
    })
  },

  updateWallSettings(username: string, signMode: WallSignMode): Promise<WallSettingsResponse> {
    return request<WallSettingsResponse>(`/wall/${encodeURIComponent(username)}/settings`, {
      method: 'PUT',
      body: { sign_mode: signMode },
      auth: true,
    })
  },

  updateWallInvited(username: string, usernames: string[]): Promise<WallSettingsResponse> {
    return request<WallSettingsResponse>(`/wall/${encodeURIComponent(username)}/invited`, {
      method: 'PUT',
      body: { usernames },
      auth: true,
    })
  },

  /* -------------------------------------------------------- biblioteca de audio */

  listAudioCategories(noStore = false): Promise<AudioCategory[]> {
    return request<AudioCategory[]>('/audio/categorias', { noStore })
  },

  createAudioCategory(nombre: string): Promise<AudioCategory> {
    return request<AudioCategory>('/audio/categorias', {
      method: 'POST',
      body: { nombre },
      auth: true,
    })
  },

  updateAudioCategory(id: number, nombre: string): Promise<AudioCategory> {
    return request<AudioCategory>(`/audio/categorias/${id}`, {
      method: 'PUT',
      body: { nombre },
      auth: true,
    })
  },

  deleteAudioCategory(id: number): Promise<void> {
    return request<void>(`/audio/categorias/${id}`, { method: 'DELETE', auth: true })
  },

  listAudioSounds(params: AudioListParams = {}): Promise<AudioSound[]> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.categoria) query.set('categoria', String(params.categoria))
    if (params.orden) query.set('orden', params.orden)
    if (params.estado) query.set('estado', params.estado)
    if (params.limite) query.set('limite', String(params.limite))
    if (params.offset) query.set('offset', String(params.offset))
    const suffix = query.toString()
    return request<AudioSound[]>(`/audio/sonidos${suffix ? `?${suffix}` : ''}`, {
      auth: Boolean(params.estado && params.estado !== 'activo'),
    })
  },

  getAudioSound(id: number): Promise<AudioSound> {
    return request<AudioSound>(`/audio/sonidos/${id}`)
  },

  /** URL firmada y temporal para reproducir (no requiere sesión). */
  getAudioStream(id: number): Promise<AudioReadURL> {
    // auth: true envía el token si existe: la administración puede escuchar
    // también audios ocultos, y el público sigue funcionando sin sesión.
    return request<AudioReadURL>(`/audio/sonidos/${id}/stream`, { auth: true, noStore: true })
  },

  /** URL firmada para descargar; requiere una cuenta registrada. */
  getAudioDownload(id: number): Promise<AudioReadURL> {
    return request<AudioReadURL>(`/audio/sonidos/${id}/download`, { auth: true, noStore: true })
  },

  createAudioSound(payload: AudioSoundInput): Promise<AudioSound> {
    return request<AudioSound>('/audio/sonidos', { method: 'POST', body: payload, auth: true })
  },

  updateAudioSound(id: number, payload: UpdateAudioSoundInput): Promise<AudioSound> {
    return request<AudioSound>(`/audio/sonidos/${id}`, {
      method: 'PUT',
      body: payload,
      auth: true,
    })
  },

  deleteAudioSound(id: number): Promise<void> {
    return request<void>(`/audio/sonidos/${id}`, { method: 'DELETE', auth: true })
  },

  registerAudioPlay(id: number): Promise<void> {
    return request<void>(`/audio/sonidos/${id}/reproducir`, { method: 'POST' })
  },

  registerAudioExit(id: number): Promise<void> {
    return request<void>(`/audio/sonidos/${id}/salida`, { method: 'POST', auth: true })
  },

  /** Notificaciones internas: bandeja paginada. */
  listNotifications(limit = 20, offset = 0): Promise<NotificationListResponse> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    return request<NotificationListResponse>(`/notifications?${params.toString()}`, {
      auth: true,
    })
  },

  /** Solo el número para el globo de la campana. */
  getUnreadNotificationCount(): Promise<UnreadNotificationCountResponse> {
    return request<UnreadNotificationCountResponse>('/notifications/unread-count', { auth: true })
  },

  markNotificationRead(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/notifications/${id}/read`, {
      method: 'POST',
      auth: true,
    })
  },

  markAllNotificationsRead(): Promise<{ message: string; updated: number }> {
    return request<{ message: string; updated: number }>('/notifications/read-all', {
      method: 'POST',
      auth: true,
    })
  },
}

/** Sube el archivo directo al almacenamiento con la URL firmada. */
export async function uploadFileToStorage(presign: PresignResponse, file: File): Promise<void> {
  const response = await fetch(presign.upload_url, {
    method: 'PUT',
    headers: presign.headers,
    body: file,
  }).catch(() => {
    throw new ApiError(
      0,
      'No pudimos subir el archivo. Revisa tu conexión y la configuración de CORS del bucket.',
    )
  })
  if (!response.ok) {
    throw new ApiError(
      response.status,
      'No se pudo subir el archivo al almacenamiento. Revisa la configuración de CORS del bucket.',
    )
  }
}
