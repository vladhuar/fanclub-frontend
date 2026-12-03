import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../config'
import { api, uploadFileToStorage } from '../lib/api'
import { compressImage } from '../lib/imageCompress'
import { parseYouTubeVideoId } from '../lib/youtube'
import type { MediaInput, WallSignature } from '../types'
import { Alert, FieldLabel, inputClass } from './ui'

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
 * Modal para dejar la firma propia en el muro de otro miembro.
 * Permite texto, canción opcional, una imagen comprimida y un video de YouTube.
 */
export function WallSignatureModal({
  username,
  ownerName,
  onClose,
  onCreated,
}: {
  username: string
  ownerName: string
  onClose: () => void
  onCreated: (signature: WallSignature) => void
}) {
  const [body, setBody] = useState('')
  const [song, setSong] = useState('')
  const [image, setImage] = useState<SelectedImage | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [videoUrl, setVideoUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const videoId = parseYouTubeVideoId(videoUrl)
  const submittingRef = useRef(submitting)
  submittingRef.current = submitting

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
    } finally {
      setCompressing(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting || compressing) return

    const cleanBody = body.trim()
    if (!cleanBody) {
      setError('Escribí el texto de tu firma.')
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
      const media: MediaInput[] = []

      if (image) {
        setProgress('Subiendo imagen…')
        const presign = await api.presignUpload(image.file.type, image.file.name, 'wall')
        await uploadFileToStorage(presign, image.file)
        media.push({ kind: 'image', url: presign.public_url })
      }

      if (cleanVideo) {
        media.push({ kind: 'video', url: cleanVideo })
      }

      setProgress('Firmando…')
      const created = await api.createWallSignature(username, {
        body: cleanBody,
        favorite_song: song.trim(),
        media,
      })
      onCreated(created)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos publicar tu firma.')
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
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Slam</p>
            <h2 id="wall-modal-title" className="mt-1 font-display text-3xl uppercase leading-none">
              Firmar el muro
            </h2>
            <p className="mt-2 text-sm text-mute">
              Tu firma en el muro de <strong className="text-paper">{ownerName}</strong>. Podés
              editarla o borrarla cuando quieras.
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

        <form onSubmit={handleSubmit} className="mt-5" noValidate>
          <FieldLabel htmlFor="wall-modal-body">Tu firma *</FieldLabel>
          <textarea
            id="wall-modal-body"
            ref={bodyRef}
            rows={4}
            maxLength={MAX_BODY}
            className={`${inputClass} min-h-[110px] resize-y text-sm`}
            placeholder="¿Qué le querés decir?"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
          />
          <div className="mt-1 flex justify-end">
            <span className="font-mono text-xs text-mute">
              {body.length}/{MAX_BODY}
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
              {image ? (
                <div className="rounded-xl border border-line bg-ink p-2">
                  <img
                    src={image.previewUrl}
                    alt="Vista previa de tu imagen"
                    className="h-28 w-full rounded-lg object-cover"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] leading-tight text-mute">
                      {image.originalBytes !== image.file.size
                        ? `${megabytes(image.originalBytes)} → ${megabytes(image.file.size)}`
                        : megabytes(image.file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={clearImage}
                      className="text-xs font-bold text-mute transition-colors hover:text-red-300"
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
                  className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-sm font-bold text-mute transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
                >
                  {compressing ? 'Optimizando…' : '+ Agregar imagen'}
                  <span className="text-[11px] font-normal">JPG, PNG o WebP · se comprime al subir</span>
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
                onChange={(event) => setVideoUrl(event.target.value)}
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
                  Pegá el enlace del video. Se reproduce dentro de tu firma.
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="mt-4">
              <Alert tone="error">{error}</Alert>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-xs text-mute">{progress ?? 'Hasta una imagen y un video.'}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-md border border-line px-4 py-2.5 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || compressing || !body.trim()}
                className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
              >
                {submitting ? 'Firmando…' : 'Firmar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
