import { useMemo, useState } from 'react'
import { Avatar } from './Avatar'
import { inputClass } from './ui'

/**
 * Estilos de DiceBear que ofrecemos. Es una lista corta a propósito: el usuario
 * elige entre pocas variantes y puede generar otra semilla si no le gusta.
 */
const AVATAR_STYLES = [
  { id: 'adventurer-neutral', label: 'Aventurero' },
  { id: 'bottts-neutral', label: 'Robot' },
  { id: 'fun-emoji', label: 'Emoji' },
  { id: 'lorelei-neutral', label: 'Ilustrado' },
  { id: 'notionists-neutral', label: 'Notionist' },
  { id: 'pixel-art-neutral', label: 'Pixel' },
] as const

const DICEBEAR_BASE = 'https://api.dicebear.com/9.x'

/** URL estable del avatar para un estilo y una semilla. */
function avatarURL(style: string, seed: string): string {
  return `${DICEBEAR_BASE}/${style}/png?seed=${encodeURIComponent(seed)}&size=256`
}

/**
 * Selector de avatar con DiceBear. Guarda la URL elegida en el mismo campo
 * `avatar_url` del perfil, así que no requiere cambios en el backend.
 */
export function AvatarPicker({
  value,
  seed,
  name,
  onChange,
}: {
  value: string
  /** Semilla inicial; normalmente el nombre de usuario. */
  seed: string
  /** Nombre visible para el avatar de respaldo. */
  name: string
  onChange: (value: string) => void
}) {
  const [variation, setVariation] = useState(0)
  const [customOpen, setCustomOpen] = useState(false)

  const baseSeed = seed.trim() || name.trim() || 'fanclub'
  const effectiveSeed = variation === 0 ? baseSeed : `${baseSeed}-${variation}`

  const options = useMemo(
    () =>
      AVATAR_STYLES.map((style) => ({
        ...style,
        url: avatarURL(style.id, effectiveSeed),
      })),
    [effectiveSeed],
  )

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-paper">Avatar</p>
        <button
          type="button"
          onClick={() => setVariation((current) => current + 1)}
          className="rounded-md border border-line px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-mute transition-colors hover:border-brand hover:text-brand"
        >
          Variar opciones
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-ink p-3">
        <Avatar name={name || 'Miembro'} src={value || null} size="lg" />
        <div className="min-w-0">
          <p className="text-sm font-bold">Tu avatar actual</p>
          <p className="mt-0.5 text-xs leading-relaxed text-mute">
            Elegí una de las opciones o pegá una URL propia. Si no elegís ninguna se muestran tus
            iniciales.
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {options.map((option) => {
          const selected = value === option.url

          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              title={option.label}
              onClick={() => onChange(option.url)}
              className={`group overflow-hidden rounded-xl border bg-ink p-1 text-center transition-colors ${
                selected
                  ? 'border-brand ring-1 ring-brand'
                  : 'border-line hover:border-mute/60'
              }`}
            >
              <img
                src={option.url}
                alt={`Avatar ${option.label}`}
                loading="lazy"
                className="aspect-square w-full rounded-lg object-cover"
              />
              <span className="mt-1 block truncate text-[9px] font-bold uppercase tracking-wide text-mute group-hover:text-paper">
                {option.label}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onChange('')}
          className="rounded-md border border-line px-3 py-1.5 text-xs font-bold text-mute transition-colors hover:border-brand hover:text-brand"
        >
          Quitar avatar
        </button>
        <button
          type="button"
          onClick={() => setCustomOpen((open) => !open)}
          className="rounded-md border border-line px-3 py-1.5 text-xs font-bold text-mute transition-colors hover:border-brand hover:text-brand"
        >
          {customOpen ? 'Ocultar URL personalizada' : 'Usar URL personalizada'}
        </button>
      </div>

      {customOpen && (
        <div className="mt-3">
          <label htmlFor="profile-avatar-custom" className="mb-2 block text-xs font-bold text-mute">
            URL de imagen
          </label>
          <input
            id="profile-avatar-custom"
            type="url"
            className={inputClass}
            placeholder="https://api.dicebear.com/9.x/identicon/png?seed=tu-usuario"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </div>
  )
}
