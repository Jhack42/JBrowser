export type BrowserCinematicLightingState = {
  enabled: boolean
  mode: 'off' | 'segmentado' | 'anillo' | 'pegado'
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

function rgbToRgba(color: string, alpha: number): string {
  const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!match) return `rgba(24,24,24,${alpha})`
  return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})`
}

export function syncCinematicLighting(
  state: BrowserCinematicLightingState,
  enabled: boolean
): void {
  const root = document.documentElement
  if (!enabled) {
    root.style.removeProperty('--cinematic-header-background')
    window.browserCinematicLighting?.setState(null)
    return
  }

  root.style.setProperty(
    '--cinematic-header-background',
    `linear-gradient(90deg, ${rgbToRgba(state.leftColor, 0.2)} 0%, ${rgbToRgba(state.topLeftColor, 0.24)} 18%, ${rgbToRgba(state.topColor, 0.3)} 50%, ${rgbToRgba(state.topRightColor, 0.24)} 82%, ${rgbToRgba(state.rightColor, 0.2)} 100%)`
  )
  window.browserCinematicLighting?.setState(state)
}

export function clearCinematicLighting(): void {
  document.documentElement.style.removeProperty('--cinematic-header-background')
  window.browserCinematicLighting?.setState(null)
}
