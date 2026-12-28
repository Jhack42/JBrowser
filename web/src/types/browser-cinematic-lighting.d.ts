import type { BrowserCinematicLightingState } from '@/lib/cinematic-lighting'

declare global {
  interface Window {
    browserCinematicLighting?: {
      setState: (state: BrowserCinematicLightingState | null) => void
    }
  }
}

export {}
