import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { AuthorSummary, WallSettingsResponse, WallSignMode } from '../types'
import { Alert, inputClass } from './ui'

const MODES: Array<{ value: WallSignMode; label: string; detail: string }> = [
  {
    value: 'everyone',
    label: 'Todos los miembros',
    detail: 'Cualquier miembro activo puede dejar una firma.',
  },
  {
    value: 'invited',
    label: 'Solo invitados',
    detail: 'Solo los miembros que agregues abajo pueden firmar.',
  },
  {
    value: 'closed',
    label: 'Libro cerrado',
    detail: 'Nadie nuevo puede firmar. Las firmas actuales siguen visibles.',
  },
]

/**
 * Ajustes del libro propio: modo de firma y lista de invitados.
 * Solo se muestra al dueño, que es quien puede cambiarlos.
 */
export function WallSettingsPanel({ username }: { username: string }) {
  const queryClient = useQueryClient()
  const settings = useQuery({
    queryKey: ['wall-settings', username],
    queryFn: () => api.getWallSettings(username),
    staleTime: 30_000,
  })

  const [mode, setMode] = useState<WallSignMode>('everyone')
  const [invited, setInvited] = useState<AuthorSummary[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!settings.data) return
    setMode(settings.data.sign_mode)
    setInvited(settings.data.invited)
  }, [settings.data])

  const applyResponse = (response: WallSettingsResponse) => {
    setMode(response.sign_mode)
    setInvited(response.invited)
    queryClient.setQueryData(['wall-settings', username], response)
    // can_sign cambia para los invitados que ya tienen el libro abierto.
    void queryClient.invalidateQueries({ queryKey: ['wall'] })
  }

  const changeMode = async (next: WallSignMode) => {
    if (busy || next === mode) return
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      applyResponse(await api.updateWallSettings(username, next))
      setSuccess(
        next === 'invited'
          ? 'Listo: solo tus invitados pueden firmar.'
          : next === 'closed'
            ? 'Listo: el libro no acepta firmas nuevas.'
            : 'Listo: todos los miembros pueden firmar.',
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos guardar el modo.')
    } finally {
      setBusy(false)
    }
  }

  const saveInvited = async (next: AuthorSummary[]) => {
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      applyResponse(
        await api.updateWallInvited(
          username,
          next.map((member) => member.username),
        ),
      )
      setSuccess('Lista de invitados actualizada.')
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos guardar los invitados.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const addInvited = async () => {
    const handle = draft.trim().replace(/^@/, '')
    if (!handle || busy) return
    if (invited.some((member) => member.username.toLowerCase() === handle.toLowerCase())) {
      setError(`@${handle} ya está en la lista.`)
      return
    }

    // El backend resuelve el username y devuelve el perfil completo.
    const optimistic: AuthorSummary = {
      id: `pending-${handle}`,
      username: handle,
      name: handle,
      avatar_url: null,
    }
    if (await saveInvited([...invited, optimistic])) {
      setDraft('')
    } else {
      // Si falló (por ejemplo, el miembro no existe), se recarga la lista real.
      void settings.refetch()
    }
  }

  const removeInvited = async (member: AuthorSummary) => {
    if (busy) return
    await saveInvited(invited.filter((item) => item.id !== member.id))
  }

  const loading = settings.isPending
  const loadError =
    settings.error instanceof Error ? settings.error.message : settings.error ? 'Error' : null

  return (
    <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Libro de huellas</p>
          <h2 className="mt-1 font-display text-3xl uppercase leading-none">Quién puede firmar</h2>
        </div>
        {mode === 'invited' && (
          <span className="font-mono text-xs text-mute">
            {invited.length} {invited.length === 1 ? 'invitado' : 'invitados'}
          </span>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-mute">Cargando ajustes…</p>
      ) : loadError ? (
        <div className="mt-4">
          <Alert tone="error">{loadError}</Alert>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {MODES.map((option) => {
              const active = mode === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => void changeMode(option.value)}
                  disabled={busy}
                  aria-pressed={active}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60 ${
                    active
                      ? 'border-brand bg-brand/10'
                      : 'border-line hover:border-brand/60'
                  }`}
                >
                  <span className="block text-sm font-bold">{option.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-mute">
                    {option.detail}
                  </span>
                </button>
              )
            })}
          </div>

          {mode === 'invited' && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-mute">
                Invitados a firmar
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {invited.length === 0 && (
                  <p className="text-sm text-mute">
                    Todavía no invitaste a nadie. Mientras tanto, nadie puede firmar.
                  </p>
                )}
                {invited.map((member) => (
                  <span
                    key={member.id}
                    className="flex items-center gap-2 rounded-full border border-line bg-ink px-3 py-1 text-sm"
                  >
                    <span className="font-bold">@{member.username}</span>
                    <button
                      type="button"
                      onClick={() => void removeInvited(member)}
                      disabled={busy}
                      aria-label={`Quitar a @${member.username}`}
                      className="text-mute transition-colors hover:text-red-300 disabled:opacity-60"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  className={`${inputClass} max-w-xs flex-1 text-sm`}
                  placeholder="@usuario"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void addInvited()
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => void addInvited()}
                  disabled={busy || !draft.trim()}
                  className="rounded-md border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-brand disabled:opacity-60"
                >
                  Agregar
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-mute">
                Escribe el nombre de usuario exacto. Solo se pueden invitar miembros activos y no
                hace falta que te sigan: la invitación es de una sola vía.
              </p>
            </div>
          )}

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
        </>
      )}
    </section>
  )
}
