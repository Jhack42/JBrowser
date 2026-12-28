import type { CSSProperties } from 'react'

export type BrowserChromeProfile = 'compact' | 'normal' | 'comfortable' | 'custom'
export type { CinematicLightingRenderer } from '../../../../preload/types'

export interface BrowserAppearanceSettings {
  profile: BrowserChromeProfile
  tabBarHeight: number
  navigationBarHeight: number
  iconSize: number
  spacing: number
  buttonSize: number
}

export const APPEARANCE_SETTINGS_STORAGE_KEY = 'navegador.appearance'

export const DEFAULT_APPEARANCE_SETTINGS: BrowserAppearanceSettings = {
  profile: 'normal',
  tabBarHeight: 36,
  navigationBarHeight: 42,
  iconSize: 16,
  spacing: 8,
  buttonSize: 32
}

export const APPEARANCE_PROFILES: Record<
  Exclude<BrowserChromeProfile, 'custom'>,
  BrowserAppearanceSettings
> = {
  compact: {
    profile: 'compact',
    tabBarHeight: 32,
    navigationBarHeight: 36,
    iconSize: 14,
    spacing: 5,
    buttonSize: 28
  },
  normal: DEFAULT_APPEARANCE_SETTINGS,
  comfortable: {
    profile: 'comfortable',
    tabBarHeight: 44,
    navigationBarHeight: 50,
    iconSize: 20,
    spacing: 12,
    buttonSize: 38
  }
}

const appearanceLimits = {
  tabBarHeight: { min: 30, max: 48 },
  navigationBarHeight: { min: 36, max: 56 },
  iconSize: { min: 12, max: 22 },
  spacing: { min: 0, max: 16 },
  buttonSize: { min: 24, max: 40 }
} as const

type AppearanceCssVariables = CSSProperties & {
  '--tab-strip-height': string
  '--navigation-bar-height': string
  '--chrome-icon-size': string
  '--chrome-spacing': string
  '--chrome-button-size': string
}

function isBrowserChromeProfile(value: unknown): value is BrowserChromeProfile {
  return value === 'compact' || value === 'normal' || value === 'comfortable' || value === 'custom'
}

function isWithinRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function isBrowserAppearanceSettings(value: unknown): value is BrowserAppearanceSettings {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    isBrowserChromeProfile(candidate['profile']) &&
    isWithinRange(
      candidate['tabBarHeight'],
      appearanceLimits.tabBarHeight.min,
      appearanceLimits.tabBarHeight.max
    ) &&
    isWithinRange(
      candidate['navigationBarHeight'],
      appearanceLimits.navigationBarHeight.min,
      appearanceLimits.navigationBarHeight.max
    ) &&
    isWithinRange(
      candidate['iconSize'],
      appearanceLimits.iconSize.min,
      appearanceLimits.iconSize.max
    ) &&
    isWithinRange(
      candidate['spacing'],
      appearanceLimits.spacing.min,
      appearanceLimits.spacing.max
    ) &&
    isWithinRange(
      candidate['buttonSize'],
      appearanceLimits.buttonSize.min,
      appearanceLimits.buttonSize.max
    )
  )
}

export function readAppearanceSettings(): BrowserAppearanceSettings {
  try {
    const stored = localStorage.getItem(APPEARANCE_SETTINGS_STORAGE_KEY)
    if (!stored) return DEFAULT_APPEARANCE_SETTINGS

    const parsed: unknown = JSON.parse(stored)
    return normalizeAppearanceSettings(parsed)
  } catch (error) {
    console.error('No se pudieron leer las preferencias de apariencia:', error)
    return DEFAULT_APPEARANCE_SETTINGS
  }
}

export function normalizeAppearanceSettings(value: unknown): BrowserAppearanceSettings {
  if (!isBrowserAppearanceSettings(value)) {
    console.error('Las preferencias de apariencia guardadas no son válidas.')
    return DEFAULT_APPEARANCE_SETTINGS
  }

  return value
}

export function getAppearanceCssVariables(
  settings: BrowserAppearanceSettings
): AppearanceCssVariables {
  return {
    '--tab-strip-height': `${settings.tabBarHeight}px`,
    '--navigation-bar-height': `${settings.navigationBarHeight}px`,
    '--chrome-icon-size': `${settings.iconSize}px`,
    '--chrome-spacing': `${settings.spacing}px`,
    '--chrome-button-size': `${settings.buttonSize}px`
  }
}
