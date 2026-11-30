/**
 * Diseños de la credencial. Cada tier tiene su propio degradado y acento; el
 * mismo objeto lo usan la tarjeta en pantalla y el canvas que genera el PNG.
 * Para agregar un diseño nuevo alcanza con sumar una entrada al mapa.
 */
export interface CredentialDesign {
  id: string
  label: string
  /** Color de acento para barras, badges y firmas. */
  accent: string
  /** Texto principal sobre el degradado. */
  paper: string
  /** Texto secundario. */
  muted: string
  front: {
    /** CSS background completo (degradado + textura). */
    background: string
    /** Extremos del degradado para el canvas. */
    canvasFrom: string
    canvasTo: string
  }
  back: {
    background: string
    canvasFrom: string
    canvasTo: string
  }
}

const DESIGNS: Record<string, CredentialDesign> = {
  Standard: {
    id: 'standard',
    label: 'Standard',
    accent: '#2f9e62',
    paper: '#f5f3ee',
    muted: 'rgba(245, 243, 238, 0.72)',
    front: {
      background:
        'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1.5px) 0 0 / 16px 16px, linear-gradient(145deg, #2f9e62 0%, #0e0e12 72%)',
      canvasFrom: '#2f9e62',
      canvasTo: '#0e0e12',
    },
    back: {
      background:
        'radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1.5px) 0 0 / 18px 18px, linear-gradient(145deg, #12643a 0%, #0e0e12 78%)',
      canvasFrom: '#12643a',
      canvasTo: '#0e0e12',
    },
  },
  VIP: {
    id: 'vip',
    label: 'VIP',
    accent: '#d4af37',
    paper: '#fff7dc',
    muted: 'rgba(255, 247, 220, 0.72)',
    front: {
      background:
        'radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1.5px) 0 0 / 14px 14px, linear-gradient(145deg, #d4af37 0%, #1a1408 74%)',
      canvasFrom: '#d4af37',
      canvasTo: '#1a1408',
    },
    back: {
      background:
        'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1.5px) 0 0 / 16px 16px, linear-gradient(145deg, #8a6d1d 0%, #141008 78%)',
      canvasFrom: '#8a6d1d',
      canvasTo: '#141008',
    },
  },
  Founder: {
    id: 'founder',
    label: 'Founder',
    accent: '#e06464',
    paper: '#ffecec',
    muted: 'rgba(255, 236, 236, 0.72)',
    front: {
      background:
        'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1.5px) 0 0 / 15px 15px, linear-gradient(145deg, #b33a3a 0%, #120b0b 74%)',
      canvasFrom: '#b33a3a',
      canvasTo: '#120b0b',
    },
    back: {
      background:
        'radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1.5px) 0 0 / 17px 17px, linear-gradient(145deg, #6d1f1f 0%, #120b0b 78%)',
      canvasFrom: '#6d1f1f',
      canvasTo: '#120b0b',
    },
  },
}

/** Diseño para un tier; si el backend manda uno desconocido cae a Standard. */
export function credentialDesign(tier?: string | null): CredentialDesign {
  if (tier && DESIGNS[tier]) return DESIGNS[tier]
  return DESIGNS.Standard
}
