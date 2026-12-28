export type CinematicLightingMode = 'off' | 'segmentado' | 'anillo' | 'pegado'

export interface CinematicLightingPoint {
  x: number
  y: number
}

export interface CinematicLightingGeometry {
  sourceWidth: number
  sourceHeight: number
  glowOffset: number
  glowThickness: number
  points: {
    center: CinematicLightingPoint
    left: CinematicLightingPoint
    right: CinematicLightingPoint
    top: CinematicLightingPoint
    bottom: CinematicLightingPoint
    topLeft: CinematicLightingPoint
    topRight: CinematicLightingPoint
    bottomLeft: CinematicLightingPoint
    bottomRight: CinematicLightingPoint
  }
}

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
  geometry?: CinematicLightingGeometry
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isCinematicLightingPoint(value: unknown): value is CinematicLightingPoint {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return isFiniteNumber(candidate['x']) && isFiniteNumber(candidate['y'])
}

function isCinematicLightingGeometry(value: unknown): value is CinematicLightingGeometry {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  if (
    !isFiniteNumber(candidate['sourceWidth']) ||
    candidate['sourceWidth'] <= 0 ||
    !isFiniteNumber(candidate['sourceHeight']) ||
    candidate['sourceHeight'] <= 0 ||
    !isFiniteNumber(candidate['glowOffset']) ||
    candidate['glowOffset'] < 0 ||
    !isFiniteNumber(candidate['glowThickness']) ||
    candidate['glowThickness'] <= 0 ||
    typeof candidate['points'] !== 'object' ||
    candidate['points'] === null
  ) {
    return false
  }
  const points = candidate['points'] as Record<string, unknown>
  return [
    'center',
    'left',
    'right',
    'top',
    'bottom',
    'topLeft',
    'topRight',
    'bottomLeft',
    'bottomRight'
  ].every((key) => isCinematicLightingPoint(points[key]))
}

export function isCinematicLightingState(value: unknown): value is CinematicLightingState {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  const mode = candidate['mode']
  return (
    typeof candidate['enabled'] === 'boolean' &&
    (mode === 'off' || mode === 'segmentado' || mode === 'anillo' || mode === 'pegado') &&
    !(candidate['enabled'] && mode === 'off') &&
    colorProperties.every((property) => isRgbColor(candidate[property])) &&
    (candidate['geometry'] === undefined || isCinematicLightingGeometry(candidate['geometry']))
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
