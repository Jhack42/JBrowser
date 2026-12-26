import { existsSync, lstatSync, readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import type { BrowserProfile } from '../../../preload/types'
import type { BrowserInstallation } from './browser-detector'

interface ChromeProfileInfo {
  name?: unknown
  user_name?: unknown
  gaia_name?: unknown
}

function isProfileDirectoryName(value: string): boolean {
  return value === 'Default' || value === 'Guest Profile' || /^Profile \d+$/.test(value)
}

function readProfileNames(userDataPath: string): Record<string, ChromeProfileInfo> {
  const localStatePath = join(userDataPath, 'Local State')
  if (!existsSync(localStatePath)) return {}

  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(localStatePath, 'utf8'))
  } catch (error) {
    throw new Error(
      `No se pudo leer Local State del perfil de Chrome: ${error instanceof Error ? error.message : 'archivo inválido'}`
    )
  }

  if (typeof parsed !== 'object' || parsed === null || !('profile' in parsed)) return {}
  const profile = parsed.profile
  if (typeof profile !== 'object' || profile === null || !('info_cache' in profile)) return {}
  const infoCache = profile.info_cache
  if (typeof infoCache !== 'object' || infoCache === null || Array.isArray(infoCache)) return {}
  return infoCache as Record<string, ChromeProfileInfo>
}

function getDisplayName(profileId: string, info?: ChromeProfileInfo): string {
  for (const candidate of [info?.name, info?.gaia_name, info?.user_name]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
  }
  if (profileId === 'Default') return 'Perfil predeterminado'
  if (profileId === 'Guest Profile') return 'Invitado'
  return profileId.replace(/^Profile /, 'Perfil ')
}

export function detectBrowserProfiles(installation: BrowserInstallation): BrowserProfile[] {
  if (!existsSync(installation.userDataPath)) return []

  const profileNames = readProfileNames(installation.userDataPath)
  const directories = readdirSync(installation.userDataPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isProfileDirectoryName(entry.name))
    .map((entry) => entry.name)
    .filter((profileId) => {
      const path = join(installation.userDataPath, profileId)
      try {
        return lstatSync(path).isDirectory()
      } catch {
        return false
      }
    })
    .sort((left, right) => {
      if (left === 'Default') return -1
      if (right === 'Default') return 1
      const leftNumber = Number(left.match(/\d+/)?.[0] ?? 0)
      const rightNumber = Number(right.match(/\d+/)?.[0] ?? 0)
      return leftNumber - rightNumber
    })

  return directories.map((id) => ({ id, name: getDisplayName(id, profileNames[id]) }))
}

export function getBrowserProfile(
  installation: BrowserInstallation,
  profileId: string
): BrowserProfile | undefined {
  if (!isProfileDirectoryName(profileId)) return
  const profile = detectBrowserProfiles(installation).find((item) => item.id === profileId)
  return profile
}

export function resolveProfilePath(
  installation: BrowserInstallation,
  profileId: string
): string {
  if (!getBrowserProfile(installation, profileId)) {
    throw new Error('El perfil seleccionado ya no está disponible.')
  }
  return join(installation.userDataPath, profileId)
}
