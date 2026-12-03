import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import type { SessionUser } from '../types'

/**
 * Banderas de funcionalidad en runtime. Se leen de `public/data/features.json`,
 * así se puede activar o apagar una sección sin recompilar la aplicación.
 *
 * Valores aceptados por bandera:
 * - `true`: visible para todos.
 * - `"admins"`: visible solo para admin y superadmin.
 * - `false` (o ausente): oculta.
 */
export type FeatureFlagValue = boolean | 'admins'

export interface FeatureFlags {
  wall: FeatureFlagValue
  notifications: FeatureFlagValue
}

const DEFAULT_FLAGS: FeatureFlags = {
  wall: false,
  notifications: false,
}

let cachedFlags: FeatureFlags | null = null
let pendingFlags: Promise<FeatureFlags> | null = null

function normalizeFlag(value: unknown): FeatureFlagValue {
  if (value === true || value === false) return value
  if (value === 'admins') return 'admins'
  return false
}

function normalizeFlags(raw: unknown): FeatureFlags {
  if (!raw || typeof raw !== 'object') return DEFAULT_FLAGS
  const record = raw as Record<string, unknown>
  return {
    wall: normalizeFlag(record.wall),
    notifications: normalizeFlag(record.notifications),
  }
}

/** Carga las banderas una sola vez por pestaña. Si el JSON falla, todo queda apagado. */
export function loadFeatures(): Promise<FeatureFlags> {
  if (cachedFlags) return Promise.resolve(cachedFlags)

  if (!pendingFlags) {
    pendingFlags = fetch('/data/features.json', { cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        cachedFlags = normalizeFlags(data)
        return cachedFlags
      })
      .catch(() => DEFAULT_FLAGS)
      .finally(() => {
        pendingFlags = null
      })
  }

  return pendingFlags
}

function isEnabled(flag: FeatureFlagValue, user: SessionUser | null): boolean {
  if (flag === true) return true
  if (flag === 'admins') return user?.role === 'admin' || user?.role === 'superadmin'
  return false
}

/** Indica si la bandera está activa para el usuario actual. */
export function useFeatureFlag(name: keyof FeatureFlags): boolean {
  const { user } = useAuth()
  const [flags, setFlags] = useState<FeatureFlags | null>(cachedFlags)

  useEffect(() => {
    let active = true
    if (!cachedFlags) {
      loadFeatures().then((value) => {
        if (active) setFlags(value)
      })
    }
    return () => {
      active = false
    }
  }, [])

  if (!flags) return false
  return isEnabled(flags[name], user)
}
