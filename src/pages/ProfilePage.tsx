import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { QRCodeCanvas } from 'qrcode.react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { brandName, club } from '../club'
import { ActionMenu } from '../components/ActionMenu'
import { Avatar } from '../components/Avatar'
import { AvatarPicker } from '../components/AvatarPicker'
import { InviteFriendsCard } from '../components/InviteFriendsCard'
import { WallSection } from '../components/WallSection'
import { WallSettingsPanel } from '../components/WallSettingsPanel'
import { Alert, FieldLabel, Spinner, inputClass } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { COUNTRIES } from '../lib/countries'
import { credentialDesign } from '../lib/credentialDesigns'
import { useFeatureFlag } from '../lib/features'
import { formatLongDate } from '../lib/format'
import { canvasToPng } from '../lib/png'
import { useSeo } from '../lib/seo'
import type { QRTokenResponse, SessionUser } from '../types'

const ROLE_LABELS: Record<string, string> = {
  member: 'Miembro',
  staff: 'Staff',
  admin: 'Administrador',
  superadmin: 'Superadmin',
}

// Medidas ID-1 (cédula de identidad / tarjeta de crédito): 85.6 × 53.98 mm.
// A 300 DPI equivalen a 1011 × 638 px.
const CARD_WIDTH_MM = 85.6
const CARD_HEIGHT_MM = 53.98
const CARD_WIDTH_PX = 1011
const CARD_HEIGHT_PX = 638
const LOGICAL_WIDTH = 1000

/** Precarga una imagen antes de abrir el diálogo de impresión. */
function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve()
    image.onerror = () => resolve()
    image.src = src
  })
}

type CredentialState =
  | { status: 'loading' }
  | { status: 'ready'; data: QRTokenResponse }
  | { status: 'missing' }
  | { status: 'inactive' }
  | { status: 'error'; message: string }

/** Credencial digital con QR verificable, reverso con frase y descarga PNG. */
function CredentialCard({ user }: { user: SessionUser }) {
  const [state, setState] = useState<CredentialState>({ status: 'loading' })
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [downloading, setDownloading] = useState<'front' | 'back' | 'both' | null>(null)
  const [printing, setPrinting] = useState(false)
  const [printImages, setPrintImages] = useState<{
    front: string
    back: string
    layout: 'pair' | 'separate'
  } | null>(null)
  const [quoteDraft, setQuoteDraft] = useState('')
  const [quoteSaving, setQuoteSaving] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [quoteSuccess, setQuoteSuccess] = useState<string | null>(null)
  const qrCanvasRef = useRef<HTMLCanvasElement>(null)
  const printTriggered = useRef(false)

  useEffect(() => {
    let active = true
    api
      .myQR()
      .then((data) => {
        if (!active) return
        setState({ status: 'ready', data })
        setQuoteDraft(data.favorite_quote ?? '')
      })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof ApiError && cause.status === 404) {
          setState({ status: 'missing' })
        } else if (cause instanceof ApiError && cause.status === 409) {
          setState({ status: 'inactive' })
        } else {
          setState({
            status: 'error',
            message:
              cause instanceof Error ? cause.message : 'No pudimos cargar tu credencial.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [])

  // Imprime las dos caras a tamaño real en hojas carta separadas. Las imágenes
  // se generan antes de abrir el diálogo para que la impresión sea fiel.
  useEffect(() => {
    if (!printImages || printTriggered.current) return
    printTriggered.current = true

    const clear = () => {
      printTriggered.current = false
      setPrintImages(null)
    }
    window.addEventListener('afterprint', clear, { once: true })
    window.print()
    const fallback = window.setTimeout(clear, 60000)

    return () => {
      window.removeEventListener('afterprint', clear)
      window.clearTimeout(fallback)
    }
  }, [printImages])

  if (state.status === 'loading') {
    return (
      <div className="rounded-2xl border border-line bg-panel p-6">
        <Spinner label="Cargando credencial…" />
      </div>
    )
  }

  if (state.status === 'missing' || state.status === 'inactive') {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel p-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">{club.labels.credential}</p>
        <p className="mt-2 font-display text-2xl uppercase">
          {state.status === 'inactive' ? 'Credencial inactiva' : 'Todavía sin credencial'}
        </p>
        <p className="mt-2 max-w-xl text-sm text-mute">
          {state.status === 'inactive'
            ? 'Un administrador puede reactivarla. Mientras tanto, el QR y la frase del reverso quedan bloqueados.'
            : 'Cuando un administrador emita tu credencial, aquí encontrarás tu serial, el QR verificable y podrás elegir la frase del reverso.'}
        </p>
      </div>
    )
  }

  if (state.status === 'error') {
    return <Alert tone="error">{state.message}</Alert>
  }

  const credential = state.data
  const design = credentialDesign(credential.tier)
  const quote = credential.favorite_quote?.trim() ?? ''
  const verifyPath = `/verificar/${credential.token}`
  const verifyURL = `${window.location.origin}${verifyPath}`

  const updateQuote = (nextQuote: string | null) => {
    setState((previous) =>
      previous.status === 'ready'
        ? { ...previous, data: { ...previous.data, favorite_quote: nextQuote } }
        : previous,
    )
  }

  const handleSaveQuote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (quoteSaving) return

    setQuoteError(null)
    setQuoteSuccess(null)
    setQuoteSaving(true)
    try {
      const response = await api.updateMyQuote(quoteDraft.trim() || null)
      updateQuote(response.favorite_quote)
      setQuoteDraft(response.favorite_quote ?? '')
      setQuoteSuccess('Frase guardada. Ya aparece en el reverso de tu credencial.')
      setSide('back')
    } catch (cause) {
      setQuoteError(cause instanceof Error ? cause.message : 'No pudimos guardar la frase.')
    } finally {
      setQuoteSaving(false)
    }
  }

  // Dibuja una cara en un canvas de 1011 × 638 px (85.6 × 53.98 mm a 300 DPI).
  const renderFaceCanvas = (face: 'front' | 'back'): HTMLCanvasElement | null => {
    const qr = qrCanvasRef.current
    if (!qr) return null

    const faceWidth = LOGICAL_WIDTH
    const scale = CARD_WIDTH_PX / faceWidth
    const faceHeight = CARD_HEIGHT_PX / scale
    const canvas = document.createElement('canvas')
    canvas.width = CARD_WIDTH_PX
    canvas.height = CARD_HEIGHT_PX
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.scale(scale, scale)

    const paintBackground = (
      offsetX: number,
      colors: { canvasFrom: string; canvasTo: string },
    ) => {
      const gradient = ctx.createLinearGradient(offsetX, 0, offsetX + faceWidth, faceHeight)
      gradient.addColorStop(0, colors.canvasFrom)
      gradient.addColorStop(1, colors.canvasTo)
      ctx.fillStyle = gradient
      ctx.fillRect(offsetX, 0, faceWidth, faceHeight)

      // Textura de puntos, equivalente a la del CSS.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
      for (let px = offsetX + 18; px < offsetX + faceWidth; px += 22) {
        for (let py = 18; py < faceHeight; py += 22) {
          ctx.fillRect(px, py, 1.5, 1.5)
        }
      }

      ctx.fillStyle = design.accent
      ctx.fillRect(offsetX, 0, faceWidth, 12)
    }

    const fitTextSize = (text: string, maxWidth: number, start: number, minimum: number) => {
      let size = start
      while (size > minimum) {
        ctx.font = `bold ${size}px Anton, Impact, sans-serif`
        if (ctx.measureText(text).width <= maxWidth) break
        size -= 2
      }
      return size
    }

    const wrapText = (text: string, maxWidth: number, maxLines: number) => {
      const lines: string[] = []
      const pushLine = (value: string) => {
        if (value) lines.push(value)
      }

      for (const paragraph of text.split('\n')) {
        const words = paragraph.split(/\s+/).filter(Boolean)
        let line = ''

        for (const word of words) {
          // Una palabra más ancha que la tarjeta se parte por caracteres para
          // que nunca se salga del reverso (por ejemplo, una URL larga).
          if (ctx.measureText(word).width > maxWidth) {
            pushLine(line)
            line = ''
            let chunk = ''
            for (const char of Array.from(word)) {
              const candidate = chunk + char
              if (ctx.measureText(candidate).width > maxWidth && chunk) {
                pushLine(chunk)
                chunk = char
              } else {
                chunk = candidate
              }
            }
            line = chunk
            continue
          }

          const candidate = line ? `${line} ${word}` : word
          if (ctx.measureText(candidate).width > maxWidth && line) {
            pushLine(line)
            line = word
          } else {
            line = candidate
          }
        }
        pushLine(line)
      }

      if (lines.length <= maxLines) return lines

      const visible = lines.slice(0, maxLines)
      const chars = Array.from(visible[maxLines - 1])
      while (chars.length > 0 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) {
        chars.pop()
      }
      visible[maxLines - 1] = `${chars.join('').trimEnd()}…`
      return visible
    }

    const drawFront = (offsetX: number) => {
      paintBackground(offsetX, design.front)

      ctx.textAlign = 'left'
      ctx.fillStyle = design.paper
      ctx.font = 'bold 44px Anton, Impact, sans-serif'
      ctx.fillText(brandName.toUpperCase(), offsetX + 56, 96)

      ctx.fillStyle = design.accent
      ctx.font = 'bold 18px monospace'
      ctx.fillText(club.labels.credential.toUpperCase(), offsetX + 56, 142)

      ctx.textAlign = 'right'
      ctx.fillStyle = design.accent
      ctx.font = 'bold 18px monospace'
      ctx.fillText((credential.tier ?? 'Standard').toUpperCase(), offsetX + faceWidth - 56, 96)
      ctx.textAlign = 'left'

      const nameSize = fitTextSize(user.name, 600, 54, 30)
      ctx.fillStyle = design.paper
      ctx.font = `bold ${nameSize}px Anton, Impact, sans-serif`
      ctx.fillText(user.name, offsetX + 56, 238, 600)

      ctx.fillStyle = design.muted
      const handle = `@${user.username}`
      let handleSize = 28
      ctx.font = `${handleSize}px sans-serif`
      while (handleSize > 16 && ctx.measureText(handle).width > 600) {
        handleSize -= 2
        ctx.font = `${handleSize}px sans-serif`
      }
      ctx.fillText(handle, offsetX + 56, 286)

      ctx.fillStyle = design.accent
      ctx.font = 'bold 18px monospace'
      ctx.fillText('SERIAL', offsetX + 56, 380)

      ctx.fillStyle = design.paper
      ctx.font = 'bold 30px monospace'
      ctx.fillText(credential.serial_number, offsetX + 56, 420)

      ctx.fillStyle = club.theme.paper
      ctx.fillRect(offsetX + 720, 150, 220, 220)
      ctx.drawImage(qr, offsetX + 735, 165, 190, 190)

      ctx.fillStyle = design.muted
      ctx.font = '20px sans-serif'
      ctx.fillText('Verifica esta credencial escaneando el QR.', offsetX + 56, 560)
    }

    const drawBack = (offsetX: number) => {
      paintBackground(offsetX, design.back)

      ctx.textAlign = 'left'
      ctx.fillStyle = design.paper
      ctx.font = 'bold 44px Anton, Impact, sans-serif'
      ctx.fillText(brandName.toUpperCase(), offsetX + 56, 96)

      ctx.fillStyle = design.accent
      ctx.font = 'bold 18px monospace'
      ctx.fillText('FRASE FAVORITA', offsetX + 56, 150)

      ctx.save()
      ctx.globalAlpha = 0.32
      ctx.fillStyle = design.accent
      ctx.font = 'bold 120px Georgia, serif'
      ctx.fillText('“', offsetX + 48, 258)
      ctx.restore()

      if (quote) {
        ctx.fillStyle = design.paper
        ctx.font = 'italic 38px Georgia, serif'
        const lines = wrapText(quote, 860, 5)
        lines.forEach((line, index) => {
          ctx.fillText(line, offsetX + 56, 236 + index * 50)
        })
      } else {
        ctx.fillStyle = design.muted
        ctx.font = 'italic 28px Georgia, serif'
        ctx.fillText('Tu frase aparecerá aquí cuando la escribas.', offsetX + 56, 250)
      }

      ctx.textAlign = 'right'
      ctx.fillStyle = design.accent
      ctx.font = 'italic 28px Georgia, serif'
      ctx.fillText(`— ${club.hero.titleAccent}`, offsetX + faceWidth - 56, 535)
      ctx.textAlign = 'left'

      ctx.fillStyle = design.muted
      ctx.font = '18px monospace'
      ctx.fillText(credential.serial_number, offsetX + 56, 590)

      ctx.textAlign = 'right'
      ctx.fillStyle = design.muted
      ctx.font = '18px sans-serif'
      ctx.fillText('Escanea el QR del frente', offsetX + faceWidth - 56, 590)
      ctx.textAlign = 'left'
    }

    if (face === 'front') drawFront(0)
    else drawBack(0)

    return canvas
  }

  /** Guarda un blob PNG con el nombre de la cara. */
  const savePng = (blob: Blob, face: 'front' | 'back') => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.download = `${club.slug}-${club.labels.credentialFile}-${credential.serial_number}-${
      face === 'front' ? 'frente' : 'reverso'
    }.png`
    link.href = url
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  /** Descarga una cara como PNG con resolución física de 300 DPI. */
  const downloadFace = async (face: 'front' | 'back') => {
    if (downloading) return
    setDownloading(face)
    try {
      await document.fonts.ready
      const canvas = renderFaceCanvas(face)
      if (!canvas) return
      savePng(await canvasToPng(canvas, 300), face)
    } finally {
      setDownloading(null)
    }
  }

  /** Descarga frente y reverso juntos, en la misma acción. */
  const downloadBoth = async () => {
    if (downloading) return
    setDownloading('both')
    try {
      await document.fonts.ready
      const frontCanvas = renderFaceCanvas('front')
      const backCanvas = renderFaceCanvas('back')
      if (!frontCanvas || !backCanvas) return

      const [frontBlob, backBlob] = await Promise.all([
        canvasToPng(frontCanvas, 300),
        canvasToPng(backCanvas, 300),
      ])
      // Los dos clicks ocurren en el mismo tick para que el navegador los
      // trate como una sola acción de descarga.
      savePng(frontBlob, 'front')
      savePng(backBlob, 'back')
    } finally {
      setDownloading(null)
    }
  }

  /** Prepara las dos caras para imprimirlas a tamaño real en hoja carta. */
  const printCredential = async (layout: 'pair' | 'separate') => {
    if (printing) return
    setPrinting(true)
    try {
      await document.fonts.ready
      const front = renderFaceCanvas('front')
      const back = renderFaceCanvas('back')
      if (!front || !back) return

      const frontUrl = front.toDataURL('image/png')
      const backUrl = back.toDataURL('image/png')
      await Promise.all([preloadImage(frontUrl), preloadImage(backUrl)])
      setPrintImages({ front: frontUrl, back: backUrl, layout })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <div>
      <div
        className="overflow-hidden rounded-2xl border bg-panel"
        style={{ borderColor: `${design.accent}66` }}
      >
        <div className={side === 'front' ? 'credential-face' : 'credential-face hidden'}>
          <div
            className="relative overflow-hidden p-6 sm:p-7"
            style={{ background: design.front.background, color: design.paper }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: design.accent }}
            />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="mx-auto w-full max-w-[10rem] shrink-0 rounded-2xl bg-paper p-3 sm:mx-0 sm:w-[11rem] sm:max-w-none">
                <QRCodeCanvas
                  ref={qrCanvasRef}
                  value={verifyURL}
                  size={512}
                  bgColor={club.theme.paper}
                  fgColor={club.theme.ink}
                  level="M"
                  title={`QR de tu credencial ${brandName}`}
                  style={{ width: '100%', height: 'auto' }}
                  className="block"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p
                    className="text-xs font-bold uppercase tracking-[0.18em]"
                    style={{ color: design.accent }}
                  >
                    {club.labels.credential}
                  </p>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                    style={{ borderColor: design.accent, color: design.accent }}
                  >
                    {credential.tier ?? 'Standard'}
                  </span>
                </div>
                <p className="mt-2 truncate font-display text-2xl uppercase leading-tight">
                  {user.name}
                </p>
                <p className="text-sm" style={{ color: design.muted }}>
                  @{user.username}
                </p>
                <p className="mt-3 break-all font-mono text-lg font-bold">
                  {credential.serial_number}
                </p>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: design.muted }}>
                  Escanea el QR para abrir tu perfil verificable. El token es estable: solo cambia si
                  un administrador rota la credencial.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className={side === 'back' ? 'credential-face' : 'credential-face hidden'}>
          <div
            className="relative flex min-h-[22rem] flex-col justify-between overflow-hidden p-6 sm:p-7"
            style={{ background: design.back.background, color: design.paper }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: design.accent }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-2 top-12 font-serif text-[9rem] leading-none"
              style={{ color: design.accent, opacity: 0.22 }}
            >
              “
            </span>

            <div className="relative">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-xl uppercase">{brandName}</p>
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.18em]"
                  style={{ color: design.accent }}
                >
                  Reverso
                </span>
              </div>
              <p
                className="mt-8 text-[10px] font-bold uppercase tracking-[0.2em]"
                style={{ color: design.accent }}
              >
                Frase favorita
              </p>
              {quote ? (
                <p className="relative mt-3 whitespace-pre-line font-serif text-2xl italic leading-snug sm:text-3xl">
                  {quote}
                </p>
              ) : (
                <p className="relative mt-3 text-sm italic" style={{ color: design.muted }}>
                  Todavía no escribiste tu frase. Puedes hacerlo abajo.
                </p>
              )}
            </div>

            <div className="relative mt-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-xs" style={{ color: design.muted }}>
                  {credential.serial_number}
                </p>
                <p
                  className="mt-1 text-[10px] uppercase tracking-[0.16em]"
                  style={{ color: design.muted }}
                >
                  Escanea el QR del frente
                </p>
              </div>
              <p className="font-display text-lg uppercase" style={{ color: design.accent }}>
                — {club.hero.titleAccent}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="no-print mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSide((current) => (current === 'front' ? 'back' : 'front'))}
          className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
        >
          {side === 'front' ? 'Ver reverso' : 'Ver frente'}
        </button>
        <ActionMenu
          label="Descargar"
          variant="primary"
          busy={downloading !== null}
          items={[
            {
              id: 'both',
              label: 'Frente y reverso',
              detail: 'Baja las dos caras en una sola acción.',
              onSelect: () => void downloadBoth(),
            },
            {
              id: 'front',
              label: 'Solo frente',
              detail: 'PNG a 300 DPI con el QR.',
              onSelect: () => void downloadFace('front'),
            },
            {
              id: 'back',
              label: 'Solo reverso',
              detail: 'PNG a 300 DPI con tu frase.',
              onSelect: () => void downloadFace('back'),
            },
          ]}
        />
        <ActionMenu
          label="Imprimir"
          busy={printing}
          busyLabel="Preparando…"
          items={[
            {
              id: 'pair',
              label: 'Ambas caras en 1 hoja',
              detail: 'Lado a lado, a tamaño real para recortar.',
              onSelect: () => void printCredential('pair'),
            },
            {
              id: 'separate',
              label: 'Una cara por hoja',
              detail: 'Ideal para imprimir a doble faz.',
              onSelect: () => void printCredential('separate'),
            },
          ]}
        />
        <Link
          to={verifyPath}
          className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
        >
          Abrir verificación
        </Link>
      </div>
      <p className="no-print mt-2 text-xs text-mute">
        Cada PNG mide {CARD_WIDTH_PX} × {CARD_HEIGHT_PX} px (300 DPI) = {CARD_WIDTH_MM} ×{' '}
        {CARD_HEIGHT_MM} mm. El menú <strong>Descargar</strong> permite bajar ambas caras o una sola.
        La impresión respeta ese tamaño real: puedes juntar ambas caras en una hoja para recortar o
        imprimir una cara por hoja para hacerlo a doble faz.
      </p>

      {printImages &&
        createPortal(
          <div className="print-sheet" aria-hidden="true">
            {printImages.layout === 'pair' ? (
              <div className="print-page print-page--pair">
                <img src={printImages.front} alt="" className="print-card" />
                <img src={printImages.back} alt="" className="print-card" />
              </div>
            ) : (
              <>
                <div className="print-page">
                  <img src={printImages.front} alt="" className="print-card" />
                </div>
                <div className="print-page">
                  <img src={printImages.back} alt="" className="print-card" />
                </div>
              </>
            )}
          </div>,
          document.body,
        )}

      <form
        onSubmit={handleSaveQuote}
        className="no-print mt-4 rounded-2xl border border-line bg-panel p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl uppercase">Frase para el reverso</p>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-mute">
              Una frase o estrofa favorita de Jose Madero. Se imprime en el reverso de tu credencial y
              puedes cambiarla cuando quieras mientras esté activa.
            </p>
          </div>
          <span className="font-mono text-xs text-mute">{quoteDraft.length}/280</span>
        </div>
        <label htmlFor="credential-quote" className="sr-only">
          Frase para el reverso de la credencial
        </label>
        <textarea
          id="credential-quote"
          className={`${inputClass} mt-3 min-h-24 resize-y`}
          maxLength={280}
          value={quoteDraft}
          onChange={(event) => setQuoteDraft(event.target.value)}
          placeholder="Escribe aquí tu frase o estrofa favorita…"
        />
        {quoteError && (
          <div className="mt-3">
            <Alert tone="error">{quoteError}</Alert>
          </div>
        )}
        {quoteSuccess && (
          <div className="mt-3">
            <Alert tone="success">{quoteSuccess}</Alert>
          </div>
        )}
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={quoteSaving}
            className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
          >
            {quoteSaving ? 'Guardando…' : 'Guardar frase'}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Formulario de edición del perfil propio. */
function EditProfileForm({ user, onClose }: { user: SessionUser; onClose: () => void }) {
  const { refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const [username, setUsername] = useState(user.username)
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone ?? '')
  const [country, setCountry] = useState(user.country ?? '')
  const [city, setCity] = useState(user.city ?? '')
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? '')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    setError(null)
    setSuccess(null)
    setSaving(true)
    try {
      const response = await api.updateProfile({
        username: username.trim(),
        name: name.trim(),
        phone: phone.trim(),
        country: country.trim().toUpperCase(),
        city: city.trim(),
        avatar_url: avatarUrl.trim() || null,
      })
      await refreshUser()
      // Nombre y avatar del autor están embebidos en cada post del feed.
      await queryClient.invalidateQueries({ queryKey: ['posts'] })
      setSuccess(response.message || 'Perfil actualizado.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos actualizar el perfil.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-panel p-6" noValidate>
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-2xl uppercase">Editar perfil</p>
        <button
          type="button"
          onClick={onClose}
          className="text-sm font-bold text-mute hover:text-brand"
        >
          Cancelar
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="profile-username">Nombre de usuario *</FieldLabel>
          <input
            id="profile-username"
            type="text"
            required
            className={inputClass}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="profile-name">Nombre *</FieldLabel>
          <input
            id="profile-name"
            type="text"
            required
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="profile-phone">Teléfono</FieldLabel>
          <input
            id="profile-phone"
            type="tel"
            className={inputClass}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="profile-country">País</FieldLabel>
          <select
            id="profile-country"
            className={inputClass}
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          >
            <option value="">Sin especificar</option>
            {COUNTRIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel htmlFor="profile-city">Ciudad</FieldLabel>
          <input
            id="profile-city"
            type="text"
            className={inputClass}
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <AvatarPicker
            value={avatarUrl}
            seed={username.trim() || name.trim() || 'fanclub'}
            name={name.trim() || username.trim() || 'Miembro'}
            onChange={setAvatarUrl}
          />
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mt-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-brand px-6 py-3 font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
        >
          {saving ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  )
}

/** Cambio de contraseña con revocación de sesiones en el backend. */
function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    if (newPassword !== confirmPassword) {
      setError('La nueva contraseña y su confirmación no coinciden.')
      return
    }
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }

    setError(null)
    setSuccess(null)
    setSaving(true)
    try {
      const response = await api.changePassword(currentPassword, newPassword)
      setSuccess(response.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos cambiar la contraseña.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line bg-panel p-6 sm:p-8"
      noValidate
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-2xl uppercase">Cambiar contraseña</p>
        <button
          type="button"
          onClick={onClose}
          className="text-sm font-bold text-mute hover:text-brand"
        >
          Cancelar
        </button>
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <FieldLabel htmlFor="current-password">Contraseña actual *</FieldLabel>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="new-password">Nueva contraseña *</FieldLabel>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className={inputClass}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="confirm-password">Confirmar contraseña *</FieldLabel>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              className={inputClass}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-mute">
        Al cambiarla se cierran las demás sesiones. Vas a necesitar iniciar sesión de nuevo cuando
        expire el token actual.
      </p>

      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mt-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-brand px-6 py-3 font-bold text-ink transition-colors hover:bg-white disabled:opacity-60"
        >
          {saving ? 'Actualizando…' : 'Actualizar contraseña'}
        </button>
      </div>
    </form>
  )
}

/** Datos de la sesión, edición de perfil y credencial. */
export function ProfilePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const wallEnabled = useFeatureFlag('wall')

  useSeo({
    title: 'Mi perfil — JMV Fans',
    path: '/perfil',
    noindex: true,
  })

  if (!user) return null

  const handleLogout = async () => {
    // Salir del perfil navegando primero evita el redirect de ProtectedRoute.
    navigate('/', { replace: true })
    await logout()
  }

  const place = [user.city, user.country].filter(Boolean).join(', ')

  return (
    <section className="grunge">
      <div className="mx-auto max-w-4xl px-5 py-12 md:py-16">
        <div className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Avatar name={user.name} src={user.avatar_url} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
                {ROLE_LABELS[user.role] ?? user.role}
              </p>
              <h1 className="mt-1 truncate font-display text-4xl uppercase leading-none">
                {user.name}
              </h1>
              <p className="mt-1 text-mute">@{user.username}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/crear"
                className="rounded-md bg-brand px-4 py-2.5 font-bold text-ink hover:bg-white"
              >
                Publicar
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-md border border-line px-4 py-2.5 font-bold hover:border-brand hover:text-brand"
              >
                Salir
              </button>
            </div>
          </div>

          <dl className="mt-8 grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-mute">Email</dt>
              <dd className="mt-1 break-all">{user.email ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-mute">Teléfono</dt>
              <dd className="mt-1">{user.phone || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-mute">Ubicación</dt>
              <dd className="mt-1">{place || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-mute">Miembro desde</dt>
              <dd className="mt-1">{formatLongDate(user.created_at)}</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
            <button
              type="button"
              onClick={() => setEditing((open) => !open)}
              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
            >
              {editing ? 'Cerrar edición' : 'Editar perfil'}
            </button>
            <button
              type="button"
              onClick={() => setChangingPassword((open) => !open)}
              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
            >
              {changingPassword ? 'Cerrar contraseña' : 'Cambiar contraseña'}
            </button>
            <Link
              to={`/u/${user.username}`}
              className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand"
            >
              Ver perfil público
            </Link>
          </div>
        </div>

        {editing && (
          <div className="mt-6">
            <EditProfileForm user={user} onClose={() => setEditing(false)} />
          </div>
        )}

        {changingPassword && (
          <div className="mt-6">
            <ChangePasswordForm onClose={() => setChangingPassword(false)} />
          </div>
        )}

        <div className="mt-6">
          <CredentialCard user={user} />
        </div>

        <div className="mt-6">
          <InviteFriendsCard />
        </div>

        {wallEnabled && (
          <div className="mt-6 space-y-6">
            <WallSettingsPanel username={user.username} />
            <WallSection
              username={user.username}
              title="Mi libro"
              description="Las firmas que otros miembros dejan en tu perfil. Puedes ocultarlas o eliminarlas cuando quieras."
            />
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Link
            to="/"
            className="rounded-2xl border border-line bg-panel p-6 transition-colors hover:border-brand"
          >
            <p className="font-display text-2xl uppercase">Ver el feed</p>
            <p className="mt-2 text-sm text-mute">Vuelve a las historias de la comunidad.</p>
          </Link>
          <Link
            to="/crear"
            className="rounded-2xl bg-brand p-6 text-ink transition-colors hover:bg-white"
          >
            <p className="font-display text-2xl uppercase">Nueva publicación</p>
            <p className="mt-2 text-sm">Comparte un logro con fotos o video.</p>
          </Link>
        </div>
      </div>
    </section>
  )
}
