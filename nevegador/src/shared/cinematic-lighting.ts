export type CinematicLightingMode = 'off' | 'segmentado' | 'anillo' | 'pegado'

export interface CinematicLightingState {
  enabled: boolean
  mode: CinematicLightingMode
  centerColor: string
  leftColor: string
  rightColor: string
  topColor: string
  bottomColor: string
  topLeftColor: string
  topRightColor: string
  bottomLeftColor: string
  bottomRightColor: string
}

const colorProperties = [
  'centerColor',
  'leftColor',
  'rightColor',
  'topColor',
  'bottomColor',
  'topLeftColor',
  'topRightColor',
  'bottomLeftColor',
  'bottomRightColor'
] as const

const rgbPattern = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/

function isRgbColor(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = rgbPattern.exec(value)
  return Boolean(match && match.slice(1).every((channel) => Number(channel) <= 255))
}

export function isCinematicLightingState(value: unknown): value is CinematicLightingState {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  const mode = candidate['mode']
  return (
    typeof candidate['enabled'] === 'boolean' &&
    (mode === 'off' || mode === 'segmentado' || mode === 'anillo' || mode === 'pegado') &&
    !(candidate['enabled'] && mode === 'off') &&
    colorProperties.every((property) => isRgbColor(candidate[property]))
  )
}

export function isCinematicLightingUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.origin === 'https://jtube.jakdev.com' || url.origin === 'https://music.jakdev.com') {
      return true
    }
    return (
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
      (url.port === '3000' || url.port === '3001' || url.port === '3013')
    )
  } catch {
    return false
  }
}
