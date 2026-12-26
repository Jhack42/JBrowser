import { isWebUrl, readChromeJson } from './chrome-sqlite'

export interface ChromeCompatibleSettings {
  homeUrl?: string
  homeUrlIsNewTab?: boolean
}

export function readChromeCompatibleSettings(profilePath: string): ChromeCompatibleSettings {
  const parsed = readChromeJson(profilePath, 'Preferences')
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Las preferencias de Chrome no tienen un formato válido.')
  }
  const preferences = parsed as Record<string, unknown>
  if (
    preferences.homepage_is_newtabpage === true
  ) {
    return { homeUrlIsNewTab: true }
  }
  if (
    preferences.homepage_is_newtabpage === false &&
    typeof preferences.homepage === 'string' &&
    isWebUrl(preferences.homepage)
  ) {
    return { homeUrl: preferences.homepage }
  }
  return {}
}
