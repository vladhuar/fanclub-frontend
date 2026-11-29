import type { KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import {
  accentAlpha,
  accentForeground,
  initials,
  readableText,
  releaseCover,
  type Release,
  type ReleaseGroup,
  type SectionId,
} from '../../lib/discography'

interface ReleaseTabsProps {
  groups: ReleaseGroup[]
  activeSection: SectionId
  activeReleaseId: string
  /** Release que está sonando en el reproductor global, si pertenece a la página. */
  playingReleaseId?: string
  onSectionChange: (section: SectionId) => void
  onReleaseChange: (releaseId: string) => void
}

/**
 * Pills de sección + tira de pestañas con miniatura por lanzamiento. El color
 * de cada pestaña sale del `accent` del release; la tarjeta del panel usa el
 * mismo color. El reproductor no se toca: solo se informa cuál está sonando.
 */
export function ReleaseTabs({
  groups,
  activeSection,
  activeReleaseId,
  playingReleaseId,
  onSectionChange,
  onReleaseChange,
}: ReleaseTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeGroup = groups.find((group) => group.id === activeSection) ?? groups[0]
  const releases = activeGroup?.releases ?? []

  const focusTab = (index: number) => {
    const release = releases[index]
    if (!release) return
    onReleaseChange(release.id)
    tabRefs.current[index]?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = releases.length - 1
    let target: number | null = null

    if (event.key === 'ArrowRight') target = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') target = index === 0 ? last : index - 1
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = last

    if (target === null) return
    event.preventDefault()
    focusTab(target)
  }

  return (
    <div className="space-y-4">
      {groups.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Secciones de la discografía"
        >
          {groups.map((group) => {
            const active = group.id === activeSection

            return (
              <button
                key={group.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSectionChange(group.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] transition-colors ${
                  active
                    ? 'border-brand bg-brand text-ink'
                    : 'border-line bg-panel text-mute hover:border-brand hover:text-brand'
                }`}
              >
                {group.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                    active ? 'bg-ink/15 text-ink' : 'bg-ink text-mute'
                  }`}
                >
                  {group.releases.length}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div
        role="tablist"
        aria-label={`${activeGroup?.label ?? 'Discografía'}: lanzamientos`}
        className="thin-scroll -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2"
      >
        {releases.map((release, index) => (
          <ReleaseTab
            key={release.id}
            release={release}
            active={release.id === activeReleaseId}
            playing={release.id === playingReleaseId}
            tabIndex={release.id === activeReleaseId ? 0 : -1}
            buttonRef={(element) => {
              tabRefs.current[index] = element
            }}
            onSelect={() => onReleaseChange(release.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          />
        ))}
      </div>
    </div>
  )
}

function ReleaseTab({
  release,
  active,
  playing,
  tabIndex,
  buttonRef,
  onSelect,
  onKeyDown,
}: {
  release: Release
  active: boolean
  playing: boolean
  tabIndex: number
  buttonRef: (element: HTMLButtonElement | null) => void
  onSelect: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const accent = release.accent
  const cover = releaseCover(release)
  const [coverFailed, setCoverFailed] = useState(false)
  const showCover = Boolean(cover) && !coverFailed

  return (
    <button
      ref={buttonRef}
      type="button"
      role="tab"
      id={`release-tab-${release.id}`}
      aria-selected={active}
      aria-controls="release-panel"
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={`group relative w-[10.5rem] shrink-0 snap-start overflow-hidden rounded-xl border bg-panel text-left transition duration-200 ${
        active ? 'border-transparent' : 'border-line hover:border-mute/60'
      }`}
      style={
        active
          ? {
              borderColor: accent,
              boxShadow: `0 0 0 1px ${accent}, 0 14px 30px ${accentAlpha(accent, 0.22)}`,
            }
          : undefined
      }
    >
      <span className="relative block aspect-[4/3] overflow-hidden">
        {showCover ? (
          <img
            src={cover ?? ''}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setCoverFailed(true)}
            className={`h-full w-full object-cover transition duration-500 ${
              active
                ? 'scale-105'
                : 'opacity-60 grayscale group-hover:opacity-90 group-hover:grayscale-0'
            }`}
          />
        ) : (
          <span
            className="grid h-full w-full place-items-center font-display text-4xl uppercase leading-none"
            style={{
              background: `linear-gradient(145deg, ${accent} 0%, rgb(var(--color-ink)) 130%)`,
              color: readableText(accent),
            }}
          >
            {initials(release.title) || '♪'}
          </span>
        )}

        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 transition-opacity"
          style={{ backgroundColor: accent, opacity: active ? 1 : 0.45 }}
        />

        {playing && (
          <span className="sr-only">En reproducción</span>
        )}

        {playing && (
          <span
            aria-hidden="true"
            title="En reproducción"
            className="absolute left-2 top-2 grid h-5 w-5 place-items-center rounded-full text-[8px]"
            style={{ backgroundColor: accent, color: readableText(accent) }}
          >
            ▶
          </span>
        )}

        {release.year !== undefined && (
          <span className="absolute right-2 top-2 rounded bg-ink/80 px-1.5 py-0.5 font-mono text-[9px] text-paper">
            {release.year}
          </span>
        )}

        <span className="absolute inset-x-0 bottom-0 block p-2.5">
          <span className="block truncate font-display text-lg uppercase leading-none text-paper">
            {release.title}
          </span>
          <span
            className="mt-1 block truncate text-[9px] font-bold uppercase tracking-[0.16em] text-mute"
            style={active ? { color: accentForeground(accent) } : undefined}
          >
            {release.type}
          </span>
        </span>
      </span>
    </button>
  )
}
