import { useEffect, useRef, useState } from 'react'
import { Alert, inputClass } from './ui'
import { copyText, registrationUrl, shareRegistration } from '../lib/share'

type Status = { tone: 'success' | 'error'; message: string } | null

/**
 * Tarjeta de `/perfil` para compartir el enlace público de registro.
 * No registra quién lo comparte ni genera códigos de invitación.
 */
export function InviteFriendsCard() {
  const url = registrationUrl()
  const [status, setStatus] = useState<Status>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const flash = (tone: 'success' | 'error', message: string) => {
    setStatus({ tone, message })
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setStatus(null), 4000)
  }

  const handleCopy = async () => {
    if (await copyText(url)) {
      flash('success', 'Enlace copiado. Ya puedes pegarlo donde quieras.')
    } else {
      flash('error', 'No pudimos copiar el enlace. Selecciónalo y cópialo manualmente.')
    }
  }

  const handleShare = async () => {
    const outcome = await shareRegistration()
    if (outcome === 'shared') {
      flash('success', 'Enlace compartido.')
    } else if (outcome === 'copied') {
      flash('success', 'Enlace copiado. Ya puedes pegarlo donde quieras.')
    } else if (outcome === 'failed') {
      flash('error', 'No pudimos compartir el enlace. Intenta copiarlo manualmente.')
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Comparte el club</p>
      <h2 className="mt-1 font-display text-2xl uppercase">Invita a tus amigos</h2>
      <p className="mt-2 text-sm leading-relaxed text-mute">
        Envía el enlace de registro para que tus amigos puedan unirse al club. Ellos deberán
        completar su registro y esperar la aprobación, igual que todos.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          readOnly
          value={url}
          aria-label="Enlace de registro"
          onFocus={(event) => event.currentTarget.select()}
          className={`${inputClass} min-w-0 flex-1 text-sm`}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex-1 rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand hover:text-brand sm:flex-none"
          >
            Copiar link
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex-1 rounded-md bg-brand px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-white sm:flex-none"
          >
            Compartir
          </button>
        </div>
      </div>

      {status && (
        <div className="mt-3">
          <Alert tone={status.tone}>{status.message}</Alert>
        </div>
      )}
    </section>
  )
}
