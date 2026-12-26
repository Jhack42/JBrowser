import { createPublicKey } from 'crypto'
import { readFileSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { getExtensionIdFromPublicKey } from './crx3'

const maximumManifestBytes = 2 * 1024 * 1024
const documentedManifestKeys = new Set([
  'name',
  'version',
  'author',
  'permissions',
  'content_scripts',
  'default_locale',
  'devtools_page',
  'short_name',
  'host_permissions',
  'manifest_version',
  'background',
  'minimum_chrome_version',
  'key'
])
const browserHandledManifestKeys = new Set([
  'action',
  'browser_action',
  'icons',
  'options_page',
  'options_ui'
])
const documentedPermissionApis = new Set([
  'management',
  'scripting',
  'storage',
  'system.storage',
  'tabs',
  'webRequest'
])

interface ChromeExtensionManifest {
  name: string
  version: string
  manifest_version: 2 | 3
  key?: string
  permissions?: string[]
  optional_permissions?: string[]
  host_permissions?: string[]
  optional_host_permissions?: string[]
  background?: {
    service_worker?: string
    scripts?: string[]
    [key: string]: unknown
  }
  minimum_chrome_version?: string
  [key: string]: unknown
}

export interface ValidatedExtensionManifest {
  name: string
  version: string
  manifestVersion: 2 | 3
  id?: string
  permissions: string[]
  hostPermissions: string[]
  warnings: string[]
  incompatibilities: string[]
}

function getStringArray(manifest: ChromeExtensionManifest, key: string): string[] {
  const value = manifest[key]
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`El campo "${key}" de manifest.json debe ser una lista de texto.`)
  }
  return value
}

function getContentScriptHosts(manifest: ChromeExtensionManifest): string[] {
  const contentScripts = manifest.content_scripts
  if (contentScripts === undefined) return []
  if (!Array.isArray(contentScripts)) {
    throw new Error('El campo "content_scripts" de manifest.json debe ser una lista.')
  }
  return contentScripts.flatMap((script) => {
    if (typeof script !== 'object' || script === null || Array.isArray(script)) {
      throw new Error('Cada entrada de "content_scripts" debe ser un objeto.')
    }
    const matches = (script as { matches?: unknown }).matches
    if (matches === undefined) return []
    if (!Array.isArray(matches) || matches.some((item) => typeof item !== 'string')) {
      throw new Error('"content_scripts.matches" debe ser una lista de patrones de texto.')
    }
    return matches
  })
}

function compareVersion(left: string, right: string): number {
  const leftParts = left.split('.').map(Number)
  const rightParts = right.split('.').map(Number)
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0)
    if (difference) return difference
  }
  return 0
}

function getManifestKey(manifest: ChromeExtensionManifest): Buffer | undefined {
  if (manifest.key === undefined) return undefined
  if (typeof manifest.key !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(manifest.key)) {
    throw new Error('El campo "key" de manifest.json no es una clave pública válida.')
  }
  const key = Buffer.from(manifest.key, 'base64')
  if (!key.length || key.toString('base64') !== manifest.key) {
    throw new Error('El campo "key" de manifest.json no es una clave pública válida.')
  }
  try {
    createPublicKey({ key, format: 'der', type: 'spki' })
  } catch {
    throw new Error('No se pudo interpretar la clave pública de manifest.json.')
  }
  return key
}

export function validateExtensionManifest(
  extensionPath: string,
  expected: { id?: string; publicKey?: Buffer; fromWebStore?: boolean } = {}
): ValidatedExtensionManifest {
  const manifestPath = join(extensionPath, 'manifest.json')
  const manifestSize = statSync(manifestPath).size
  if (manifestSize <= 0 || manifestSize > maximumManifestBytes) {
    throw new Error('manifest.json está vacío o supera el tamaño permitido.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    throw new Error(
      `No se pudo leer manifest.json: ${error instanceof Error ? error.message : 'JSON inválido'}`,
      { cause: error }
    )
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('manifest.json debe contener un objeto.')
  }
  const manifest = parsed as ChromeExtensionManifest
  if (
    typeof manifest.name !== 'string' ||
    !manifest.name.trim() ||
    typeof manifest.version !== 'string' ||
    !/^\d+(?:\.\d+){0,3}$/.test(manifest.version) ||
    (manifest.manifest_version !== 2 && manifest.manifest_version !== 3)
  ) {
    throw new Error('manifest.json debe declarar nombre, versión y manifest_version 2 o 3 válidos.')
  }

  const permissions = [
    ...new Set([
      ...getStringArray(manifest, 'permissions'),
      ...getStringArray(manifest, 'optional_permissions')
    ])
  ]
  const requiredPermissions = getStringArray(manifest, 'permissions')
  const hostPermissions = [
    ...new Set([
      ...getStringArray(manifest, 'host_permissions'),
      ...getStringArray(manifest, 'optional_host_permissions'),
      ...getContentScriptHosts(manifest)
    ])
  ]
  const manifestKey = getManifestKey(manifest)
  let id = manifestKey ? getExtensionIdFromPublicKey(manifestKey) : undefined

  if (expected.publicKey) {
    if (manifestKey && !manifestKey.equals(expected.publicKey)) {
      throw new Error('La clave de manifest.json no coincide con la firma del paquete CRX3.')
    }
    manifest.key = expected.publicKey.toString('base64')
    id = expected.id ?? getExtensionIdFromPublicKey(expected.publicKey)
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 })
  }
  if (expected.id && id && id !== expected.id) {
    throw new Error('El identificador derivado de manifest.json no coincide con el paquete.')
  }
  if (expected.id && !expected.publicKey && id !== expected.id) {
    throw new Error('La carpeta no contiene la clave pública del identificador solicitado.')
  }

  const warnings = [
    'Electron solo implementa una parte de las APIs de Chrome; una carga correcta no garantiza que todas las funciones trabajen.'
  ]
  const incompatibilities: string[] = []
  const unsupportedKeys = Object.keys(manifest).filter(
    (key) => !documentedManifestKeys.has(key) && !browserHandledManifestKeys.has(key)
  )
  if (unsupportedKeys.length) {
    warnings.push(
      `Estas claves del manifiesto no están documentadas como compatibles por Electron: ${unsupportedKeys.slice(0, 8).join(', ')}${unsupportedKeys.length > 8 ? ', …' : ''}.`
    )
  }
  if (manifest.manifest_version === 3 && manifest.background?.service_worker) {
    warnings.push(
      'Esta extensión usa un service worker de Manifest V3. Su registro y ejecución dependen de las APIs usadas por el worker.'
    )
  }
  if (manifest.action !== undefined || manifest.browser_action !== undefined) {
    warnings.push(
      'La barra propia puede abrir default_popup y mostrar default_icon; Electron no proporciona la API chrome.action/browserAction ni sus eventos.'
    )
  }
  if (manifest.commands !== undefined) {
    incompatibilities.push(
      'Esta extensión declara comandos de teclado, pero la API chrome.commands no está disponible en esta versión de Electron.'
    )
  }
  const unsupportedPermissions = permissions.filter(
    (permission) => !documentedPermissionApis.has(permission)
  )
  if (unsupportedPermissions.length) {
    warnings.push(
      `Electron no documenta soporte para estos permisos de Chrome: ${unsupportedPermissions.slice(0, 8).join(', ')}${unsupportedPermissions.length > 8 ? ', …' : ''}.`
    )
  }
  const requiredUnsupportedPermissions = requiredPermissions.filter((permission) =>
    ['contextMenus', 'downloads'].includes(permission)
  )
  if (requiredUnsupportedPermissions.length) {
    incompatibilities.push(
      `Esta extensión requiere permisos no compatibles con Electron: ${requiredUnsupportedPermissions.join(', ')}.`
    )
  }
  if (manifest.manifest_version === 2) {
    warnings.push('Manifest V2 ya no es aceptado para nuevas publicaciones en Chrome Web Store.')
  }
  if (
    manifest.minimum_chrome_version &&
    /^\d+(?:\.\d+){0,3}$/.test(manifest.minimum_chrome_version) &&
    compareVersion(process.versions.chrome ?? '0', manifest.minimum_chrome_version) < 0
  ) {
    warnings.push(
      `La extensión requiere Chromium ${manifest.minimum_chrome_version} o posterior; este navegador usa ${process.versions.chrome ?? 'una versión desconocida'}.`
    )
  }
  if (expected.fromWebStore && !expected.id) {
    throw new Error('No se pudo vincular el manifiesto con un identificador de Web Store.')
  }

  return {
    id,
    name: manifest.name.trim(),
    version: manifest.version,
    manifestVersion: manifest.manifest_version,
    permissions,
    hostPermissions,
    warnings,
    incompatibilities
  }
}
