import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../config'
import { api, uploadFileToStorage } from '../lib/api'
import { compressImage } from '../lib/imageCompress'
import { clampText, insertAtSelection, textLength } from '../lib/text'
import { parseYouTubeVideoId } from '../lib/youtube'
import type { MediaInput, WallSignature } from '../types'
import { Alert, FieldLabel, inputClass } from './ui'
import { EmojiPicker } from './EmojiPicker'

const MAX_BODY = 500
const MAX_SONG = 120

interface SelectedImage {
  file: File
  previewUrl: string
  originalBytes: number
}

function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Modal para firmar o editar la firma propia en el libro de otro miembro.
 * Permite texto, canción opcional, una imagen comprimida y un video de YouTube.
 * Con la prop `signature` funciona en modo edición y conserva la media que no
 * se haya tocado.
 */
export function WallSignatureModal({
  username,
  ownerName,
  signature,
  onClose,
  onSaved,
}: {
  username: string
  ownerName: string
  signature?: WallSignature
  onClose: () => void
  onSaved: (signature: WallSignature) => void
}) {
  const isEdit = Boolean(signature)
  const currentMedia = signature?.media ?? []
  const currentImage = currentMedia.find((item) => item.kind === 'image')
  const currentVideo = currentMedia.find((item) => item.kind === 'video')

  const [body, setBody] = useState(signature?.body ?? '')
  const [song, setSong] = useState(signature?.favorite_song ?? '')
  const [image, setImage] = useState<SelectedImage | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(currentImage?.url ?? null)
  const [videoUrl, setVideoUrl] = useState(currentVideo?.url ?? '')
  const [mediaTouched, setMediaTouched] = useState(false)
  const [compressing, setCompressing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const videoId = parseYouTubeVideoId(videoUrl)
  const previewSrc = image?.previewUrl ?? imageUrl
  const submittingRef = useRef(submitting)
  submittingRef.current = submitting

  /** Inserta un emoji en la posición del cursor del texto de la firma. */
  const insertBodyEmoji = (emoji: string) => {
    const element = bodyRef.current
    const result = insertAtSelection(element, body, emoji, MAX_BODY)
    setBody(result.value)
    window.requestAnimationFrame(() => {
      element?.focus({ preventScroll: true })
      element?.setSelectionRange(result.cursor, result.cursor)
    })
  }

  // Cierra con Escape y bloquea el scroll del fondo mientras está abierto.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingRef.current) onClose()
    }
    window.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    bodyRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  // Libera la última preview al desmontar.
  const previewRef = useRef<string | null>(null)
  previewRef.current = image?.previewUrl ?? null
  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  const clearImage = () => {
    setImage((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl)
      return null
    })
    setImageUrl(null)
    setMediaTouched(true)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Solo se aceptan imágenes JPG, PNG o WebP.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('La imagen debe pesar como máximo 10 MB.')
      return
    }

    setError(null)
    setCompressing(true)
    try {
      const optimized = await compressImage(file)
      const previewUrl = URL.createObjectURL(optimized)
      setImage((current) => {
        if (current) URL.revokeObjectURL(current.previewUrl)
        return { file: optimized, previewUrl, originalBytes: file.size }
      })
      setMediaTouched(true)
    } finally {
      setCompressing(false)
    }
  }

  // Construye la media final: reemplaza la imagen si hay una nueva, conserva la
  // existente si no se tocó y agrega el video vigente.
  const buildMedia = async (cleanVideo: string): Promise<MediaInput[]> => {
    const media: MediaInput[] = []

    if (image) {
      setProgress('Subiendo imagen…')
      const presign = await api.presignUpload(image.file.type, image.file.name, 'wall')
      await uploadFileToStorage(presign, image.file)
      media.push({ kind: 'image', url: presign.public_url })
    } else if (imageUrl) {
      media.push({ kind: 'image', url: imageUrl })
    }

    if (cleanVideo) {
      media.push({ kind: 'video', url: cleanVideo })
    }

    return media
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting || compressing) return

    const cleanBody = body.trim()
    if (!cleanBody) {
      setError('Escribe el texto de tu firma.')
      return
    }
    if (textLength(cleanBody) > MAX_BODY) {
      setError(`La firma no puede superar los ${MAX_BODY} caracteres.`)
      return
    }
    const cleanVideo = videoUrl.trim()
    if (cleanVideo && !parseYouTubeVideoId(cleanVideo)) {
      setError('El video debe ser un enlace válido de YouTube.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      if (signature) {
        // Si no se tocó la media, se omite para que el backend conserve la actual.
        const media = mediaTouched ? await buildMedia(cleanVideo) : undefined
        setProgress('Guardando…')
        const saved = await api.updateWallSignature(signature.id, {
          body: cleanBody,
          favorite_song: song.trim(),
          ...(media ? { media } : {}),
        })
        onSaved(saved)
        return
      }

      const media = await buildMedia(cleanVideo)
      setProgress('Firmando…')
      const created = await api.createWallSignature(username, {
        body: cleanBody,
        favorite_song: song.trim(),
        media,
      })
      onSaved(created)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos guardar tu firma.')
      setProgress(null)
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      role="presentation"
      onClick={() => {
        if (!submitting) onClose()
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-ink/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wall-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-2xl border border-line bg-panel shadow-2xl sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-0 sm:p-6 sm:pb-0">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Libro de huellas</p>
            <h2
              id="wall-modal-title"
              className="mt-1 font-display text-3xl uppercase leading-none"
            >
              {isEdit ? 'Editar firma' : 'Firmar el libro'}
            </h2>
            <p className="mt-2 break-words text-sm text-mute">
              {isEdit ? (
                <>
                  Tu firma en el libro de{' '}
                  <strong className="text-paper">{ownerName}</strong>. Actualiza el texto o la
                  media cuando quieras.
                </>
              ) : (
                <>
                  Tu firma en el libro de{' '}
                  <strong className="text-paper">{ownerName}</strong>. Puedes editarla o eliminarla
                  cuando quieras.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-xl leading-none transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="min-h-0 flex-1 space-y-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
            <FieldLabel htmlFor="wall-modal-body">Tu firma *</FieldLabel>
            <textarea
              id="wall-modal-body"
              ref={bodyRef}
              rows={4}
              className={`${inputClass} min-h-[110px] resize-none text-sm`}
              placeholder="¿Qué quieres decirle?"
              value={body}
              onChange={(event) => setBody(clampText(event.target.value, MAX_BODY))}
              required
            />
            <div className="mt-1 flex items-center justify-between gap-3">
              <EmojiPicker
                label="Insertar emoji en la firma"
                onPick={insertBodyEmoji}
              />
              <span className="font-mono text-xs text-mute">
                {textLength(body)}/{MAX_BODY}
              </span>
            </div>

            <div className="mt-3">
              <FieldLabel htmlFor="wall-modal-song" optional>
                Canción que te recuerda a {ownerName}
              </FieldLabel>
              <input
                id="wall-modal-song"
                type="text"
                maxLength={MAX_SONG}
                className={inputClass}
                placeholder="Artista — Canción"
                value={song}
                onChange={(event) => setSong(event.target.value)}
              />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="wall-modal-file" optional>
                  Imagen
                </FieldLabel>
                {previewSrc ? (
                  <div className="rounded-xl border border-line bg-ink p-2">
                    <img
                      src={previewSrc}
                      alt="Vista previa de tu imagen"
                      className="h-28 w-full rounded-lg object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="min-w-0 text-[11px] leading-tight text-mute">
                        {image && image.originalBytes !== image.file.size
                          ? `${megabytes(image.originalBytes)} → ${megabytes(image.file.size)}`
                          : image
                            ? megabytes(image.file.size)
                            : 'Imagen actual'}
                      </span>
                      <button
                        type="button"
                        onClick={clearImage}
                        className="shrink-0 text-xs font-bold text-mute transition-colors hover:text-red-300"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={compressing}
                    className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line px-2 text-sm font-bold text-mute transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
                  >
                    {compressing ? 'Optimizando…' : '+ Agregar imagen'}
                    <span className="text-center text-[11px] font-normal">
                      JPG, PNG o WebP · se comprime al subir
                    </span>
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  id="wall-modal-file"
                  type="file"
                  accept={ALLOWED_IMAGE_TYPES.join(',')}
                  onChange={(event) => void handleFile(event)}
                  className="sr-only"
                />
              </div>

              <div>
                <FieldLabel htmlFor="wall-modal-video" optional>
                  Video de YouTube
                </FieldLabel>
                <input
                  id="wall-modal-video"
                  type="url"
                  className={inputClass}
                  placeholder="https://youtube.com/watch?v=…"
                  value={videoUrl}
                  onChange={(event) => {
                    setVideoUrl(event.target.value)
                    setMediaTouched(true)
                  }}
                />
                {videoId ? (
                  <div className="mt-2 aspect-video overflow-hidden rounded-lg border border-line bg-ink">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                      title="Vista previa del video"
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] leading-relaxed text-mute">
                    Pega el enlace del video. Se reproduce dentro de tu firma.
                  </p>
                )}
              </div>
            </div>

            {error && (
              <div className="mt-4">
                <Alert tone="error">{error}</Alert>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-line p-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:p-6 sm:pt-4">
            <span className="text-xs text-mute">{progress ?? 'Hasta una imagen y un video.'}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 rounded-md border border-line px-4 py-2.5 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60 sm:flex-none"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || compressing || !body.trim()}
                className="flex-1 rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60 sm:flex-none"
              >
                {submitting
                  ? isEdit
                    ? 'Guardando…'
                    : 'Firmando…'
                  : isEdit
                    ? 'Guardar cambios'
                    : 'Firmar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
