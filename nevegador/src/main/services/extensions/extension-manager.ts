import { randomUUID } from 'crypto'
import {
  app,
  BrowserWindow,
  dialog,
  net,
  session,
  type Extension,
  type Session
} from 'electron'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { extname, isAbsolute, join, relative, resolve, sep } from 'path'
import type {
  BrowserExtensionInfo,
  BrowserExtensionSource,
  BrowserExtensionState,
  ExtensionInstallProgress,
  StagedBrowserExtension
} from '../../../preload/types'
import { getDirectoryIntegrityHash } from './directory-integrity'
import { validateExtensionManifest, type ValidatedExtensionManifest } from './manifest-validation'
import { copyUnpackedExtension, extractExtensionArchive } from './safe-extract'
import { verifyCrx3 } from './crx3'

const maximumPackageBytes = 120 * 1024 * 1024
const maximumRedirects = 5
const stageLifetimeMs = 30 * 60 * 1000
const extensionIdPattern = /^[a-p]{32}$/
const extensionSources: BrowserExtensionSource[] = [
  'chrome-web-store',
  'local-crx',
  'developer-folder'
]

interface StoredExtension
  extends Omit<BrowserExtensionInfo, 'hasPopup' | 'hasOptionsPage'> {
  relativePath: string
  integrityHash: string
}

interface StoredExtensionCandidate
  extends Omit<StoredExtension, 'incompatibilities' | 'pinned' | 'pinnedOrder'> {
  incompatibilities?: string[]
  pinned?: boolean
  pinnedOrder?: number
}

interface PendingExtension {
  token: string
  directory: string
  integrityHash: string
  source: BrowserExtensionSource
  expectedId?: string
  publicKey?: Buffer
  signatureVerified: boolean
  manifest: ValidatedExtensionManifest
  createdAt: number
}

type ProgressHandler = (progress: ExtensionInstallProgress) => void

function isWithinDirectory(root: string, target: string): boolean {
  const pathFromRoot = relative(root, target)
  return (
    pathFromRoot !== '' &&
    pathFromRoot !== '..' &&
    !pathFromRoot.startsWith(`..${sep}`) &&
    !isAbsolute(pathFromRoot)
  )
}

function getStoreExtensionId(urlText: string): string {
  let url: URL
  try {
    url = new URL(urlText)
  } catch {
    throw new Error('La página actual no es una dirección de Chrome Web Store válida.')
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error('La instalación solo se permite desde una página HTTPS oficial de Web Store.')
  }

  const parts = url.pathname.split('/').filter(Boolean)
  const isNewStore = url.hostname === 'chromewebstore.google.com'
  const isLegacyStore = url.hostname === 'chrome.google.com'
  const validPath = isNewStore
    ? parts.length === 3 && parts[0] === 'detail'
    : isLegacyStore && parts.length === 4 && parts[0] === 'webstore' && parts[1] === 'detail'
  const extensionId = parts.at(-1) ?? ''
  if (!validPath || !extensionIdPattern.test(extensionId)) {
    throw new Error('Abre la página de detalles de una extensión en Chrome Web Store.')
  }
  return extensionId
}

function isTrustedStoreDownloadUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    (url.hostname === 'clients2.google.com' ||
      url.hostname === 'googleusercontent.com' ||
      url.hostname.endsWith('.googleusercontent.com'))
  )
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function getIconPaths(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  const icons = asRecord(value)
  if (!icons) return []
  return Object.entries(icons)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .sort((left, right) => {
      const leftSize = Number(left[0])
      const rightSize = Number(right[0])
      return Math.abs(leftSize - 32) - Math.abs(rightSize - 32)
    })
    .map(([, path]) => path)
}

function isBrowserExtensionSource(value: unknown): value is BrowserExtensionSource {
  return extensionSources.includes(value as BrowserExtensionSource)
}

function isStoredExtension(value: unknown): value is StoredExtensionCandidate {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<StoredExtension>
  return (
    typeof record.id === 'string' &&
    extensionIdPattern.test(record.id) &&
    typeof record.name === 'string' &&
    typeof record.version === 'string' &&
    typeof record.enabled === 'boolean' &&
    (record.pinned === undefined || typeof record.pinned === 'boolean') &&
    (record.pinnedOrder === undefined ||
      (Number.isSafeInteger(record.pinnedOrder) && record.pinnedOrder >= 0)) &&
    isBrowserExtensionSource(record.source) &&
    typeof record.signatureVerified === 'boolean' &&
    isStringArray(record.permissions) &&
    isStringArray(record.hostPermissions) &&
    isStringArray(record.warnings) &&
    (record.incompatibilities === undefined || isStringArray(record.incompatibilities)) &&
    (record.error === undefined || typeof record.error === 'string') &&
    typeof record.relativePath === 'string' &&
    /^[a-f0-9]{64}$/.test(record.integrityHash ?? '')
  )
}

function toPublicExtension(record: StoredExtension): BrowserExtensionInfo {
  return {
    id: record.id,
    name: record.name,
    version: record.version,
    enabled: record.enabled,
    pinned: record.pinned,
    pinnedOrder: record.pinnedOrder,
    source: record.source,
    signatureVerified: record.signatureVerified,
    permissions: record.permissions,
    hostPermissions: record.hostPermissions,
    warnings: record.warnings,
    incompatibilities: record.incompatibilities,
    hasPopup: false,
    hasOptionsPage: false,
    ...(record.error ? { error: record.error } : {})
  }
}

function toStagedExtension(pending: PendingExtension): StagedBrowserExtension {
  return {
    token: pending.token,
    ...(pending.manifest.id ? { id: pending.manifest.id } : {}),
    name: pending.manifest.name,
    version: pending.manifest.version,
    source: pending.source,
    permissions: pending.manifest.permissions,
    hostPermissions: pending.manifest.hostPermissions,
    warnings: pending.manifest.warnings,
    incompatibilities: pending.manifest.incompatibilities,
    signatureVerified: pending.signatureVerified
  }
}

export class ExtensionManager {
  private readonly root: string
  private readonly stagingRoot: string
  private readonly installedRoot: string
  private readonly registryPath: string
  private records: StoredExtension[] = []
  private readonly pending = new Map<string, PendingExtension>()
  private readonly pendingTimers = new Map<string, NodeJS.Timeout>()
  private readonly committing = new Set<string>()
  private readonly warnings: string[] = []
  private registryReadable = true
  private readonly browserSession: Session

  constructor(browserSession: Session = session.defaultSession) {
    this.browserSession = browserSession
    this.root = join(app.getPath('userData'), 'extensions')
    this.stagingRoot = join(this.root, '.staging')
    this.installedRoot = join(this.root, 'installed')
    this.registryPath = join(this.root, 'registry.json')
  }

  async initialize(): Promise<void> {
    mkdirSync(this.stagingRoot, { recursive: true, mode: 0o700 })
    mkdirSync(this.installedRoot, { recursive: true, mode: 0o700 })
    for (const entry of readdirSync(this.stagingRoot)) {
      rmSync(join(this.stagingRoot, entry), { recursive: true, force: true })
    }

    try {
      this.records = this.readRegistry()
    } catch (error) {
      this.registryReadable = false
      this.warnings.push(
        `No se pudo leer el registro de extensiones: ${error instanceof Error ? error.message : 'archivo inválido'}. No se cargó ninguna extensión guardada.`
      )
      console.error(this.warnings[this.warnings.length - 1], error)
      return
    }

    let changed = false
    for (const record of this.records) {
      if (!record.enabled) continue
      try {
        const path = this.getManagedPath(record.relativePath)
        if (!existsSync(path)) throw new Error('No se encuentra la carpeta instalada.')
        const integrityHash = await getDirectoryIntegrityHash(path)
        if (integrityHash !== record.integrityHash) {
          throw new Error('Los archivos cambiaron desde la instalación; se rechazó su carga.')
        }
        const manifest = validateExtensionManifest(path, {
          ...(record.signatureVerified ? { id: record.id } : {})
        })
        record.incompatibilities = manifest.incompatibilities
        if (manifest.incompatibilities.length) {
          throw new Error(manifest.incompatibilities.join(' '))
        }
        if (manifest.id && manifest.id !== record.id) {
          throw new Error('El identificador del manifiesto no coincide con el registro.')
        }
        const loaded = await this.browserSession.extensions.loadExtension(path, {
          allowFileAccess: false
        })
        if (loaded.id !== record.id) {
          this.browserSession.extensions.removeExtension(loaded.id)
          throw new Error('Electron asignó un identificador distinto al registrado.')
        }
        record.error = undefined
      } catch (error) {
        record.enabled = false
        record.error = `No se pudo restaurar: ${error instanceof Error ? error.message : 'falló la carga'}` 
        this.warnings.push(`${record.name}: ${record.error}`)
        console.error(`No se pudo restaurar la extensión ${record.id}:`, error)
        changed = true
      }
    }
    if (changed) this.persistRegistry()
  }

  getState(): BrowserExtensionState {
    const loadedIds = new Set(
      this.browserSession.extensions.getAllExtensions().map((extension) => extension.id)
    )
    return {
      extensions: this.records
        .map((record) => ({
          ...this.getPublicExtension(record),
          enabled: loadedIds.has(record.id)
        }))
        .sort((left, right) => {
          if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
          return left.pinnedOrder - right.pinnedOrder
        }),
      warnings: [...this.warnings]
    }
  }

  async getExtensionPageUrl(
    extensionId: string,
    page: 'popup' | 'options'
  ): Promise<string | null> {
    if (!extensionIdPattern.test(extensionId)) {
      throw new Error('El identificador de extensión no es válido.')
    }
    const record = this.records.find((item) => item.id === extensionId)
    if (!record) throw new Error('La extensión ya no está instalada.')
    if (!record.enabled || !this.browserSession.extensions.getExtension(extensionId)) {
      throw new Error('Activa la extensión antes de abrir su página.')
    }
    await this.verifyRecordIntegrity(record)
    const manifest = this.readManifest(record)
    const resource = this.getPageResource(record, manifest, page)
    if (!resource) return null
    return resource.url
  }

  getExtensionIcon(extensionId: string): string | null {
    if (!extensionIdPattern.test(extensionId)) {
      throw new Error('El identificador de extensión no es válido.')
    }
    const record = this.records.find((item) => item.id === extensionId)
    if (!record) throw new Error('La extensión ya no está instalada.')
    const manifest = this.readManifest(record)
    return this.getIconDataUrl(record, manifest) ?? null
  }

  setPinned(extensionId: string, pinned: boolean): BrowserExtensionInfo {
    if (!extensionIdPattern.test(extensionId)) {
      throw new Error('El identificador de extensión no es válido.')
    }
    if (typeof pinned !== 'boolean') throw new Error('El estado de fijado no es válido.')
    const record = this.records.find((item) => item.id === extensionId)
    if (!record) throw new Error('La extensión ya no está instalada.')
    if (record.pinned === pinned) return this.getPublicExtension(record)

    const previousPinned = record.pinned
    const previousOrder = record.pinnedOrder
    record.pinned = pinned
    if (pinned) {
      record.pinnedOrder =
        this.records.reduce(
          (highest, item) => (item.pinned ? Math.max(highest, item.pinnedOrder) : highest),
          -1
        ) + 1
    }
    try {
      this.persistRegistry()
    } catch (error) {
      record.pinned = previousPinned
      record.pinnedOrder = previousOrder
      throw error
    }
    return this.getPublicExtension(record)
  }

  reorderPinned(extensionIds: string[]): void {
    if (!Array.isArray(extensionIds) || !extensionIds.every((id) => extensionIdPattern.test(id))) {
      throw new Error('La lista de extensiones fijadas no es válida.')
    }
    const pinnedRecords = this.records.filter((record) => record.pinned)
    const pinnedIds = new Set(pinnedRecords.map((record) => record.id))
    if (
      extensionIds.length !== pinnedRecords.length ||
      new Set(extensionIds).size !== extensionIds.length ||
      extensionIds.some((id) => !pinnedIds.has(id))
    ) {
      throw new Error('La lista debe incluir cada extensión fijada exactamente una vez.')
    }

    const previousOrders = new Map(pinnedRecords.map((record) => [record.id, record.pinnedOrder]))
    extensionIds.forEach((id, index) => {
      const record = pinnedRecords.find((item) => item.id === id)
      if (record) record.pinnedOrder = index
    })
    try {
      this.persistRegistry()
    } catch (error) {
      for (const record of pinnedRecords) {
        record.pinnedOrder = previousOrders.get(record.id) ?? record.pinnedOrder
      }
      throw error
    }
  }

  async stageWebStoreExtension(url: string, onProgress: ProgressHandler): Promise<StagedBrowserExtension> {
    const extensionId = getStoreExtensionId(url)
    const packageBuffer = await this.downloadFromWebStore(extensionId, onProgress)
    onProgress({ phase: 'Verificando firma CRX3…', receivedBytes: 0, totalBytes: 0 })
    const verified = verifyCrx3(packageBuffer, extensionId)
    return this.stageCrxPackage(
      packageBuffer,
      'chrome-web-store',
      verified,
      true,
      onProgress
    )
  }

  async stageLocalExtension(
    kind: 'folder' | 'crx',
    parentWindow: BrowserWindow,
    onProgress: ProgressHandler
  ): Promise<StagedBrowserExtension | null> {
    const result = await dialog.showOpenDialog(parentWindow, {
      title: kind === 'folder' ? 'Seleccionar carpeta de extensión' : 'Seleccionar paquete CRX3',
      properties: kind === 'folder' ? ['openDirectory'] : ['openFile'],
      ...(kind === 'crx' ? { filters: [{ name: 'Paquetes de extensión', extensions: ['crx'] }] } : {})
    })
    if (result.canceled || !result.filePaths[0]) return null

    const selectedPath = result.filePaths[0]
    const token = randomUUID()
    const directory = join(this.stagingRoot, token)
    try {
      if (kind === 'folder') {
        mkdirSync(directory, { recursive: false, mode: 0o700 })
        onProgress({ phase: 'Copiando y validando la carpeta…', receivedBytes: 0, totalBytes: 0 })
        copyUnpackedExtension(selectedPath, directory)
        const manifest = validateExtensionManifest(directory)
        manifest.warnings.unshift(
          'Modo desarrollador: la carpeta no tiene una firma CRX verificada. El código se ejecutará con los permisos declarados.'
        )
        const pending = await this.createPending(
          token,
          directory,
          'developer-folder',
          manifest,
          false
        )
        return toStagedExtension(pending)
      } else {
        const info = lstatSync(selectedPath)
        if (!info.isFile() || info.isSymbolicLink() || info.size > maximumPackageBytes) {
          throw new Error('El archivo CRX no es regular o supera el tamaño máximo permitido.')
        }
        onProgress({
          phase: 'Leyendo el paquete CRX3…',
          receivedBytes: info.size,
          totalBytes: info.size
        })
        const packageBuffer = readFileSync(selectedPath)
        onProgress({ phase: 'Verificando firma CRX3…', receivedBytes: 0, totalBytes: 0 })
        const verified = verifyCrx3(packageBuffer)
        return await this.stageCrxPackage(
          packageBuffer,
          'local-crx',
          verified,
          false,
          onProgress,
          token,
          directory
        )
      }
    } catch (error) {
      this.removeStageDirectory(directory)
      throw error
    }
  }

  async confirmInstall(token: string): Promise<BrowserExtensionInfo> {
    if (this.committing.has(token)) {
      throw new Error('Esta instalación ya se está confirmando.')
    }
    this.committing.add(token)
    try {
      return await this.commitInstall(token)
    } finally {
      this.committing.delete(token)
    }
  }

  private async commitInstall(token: string): Promise<BrowserExtensionInfo> {
    const pending = this.pending.get(token)
    if (!pending) throw new Error('La solicitud de instalación ya no está disponible.')
    if (Date.now() - pending.createdAt > stageLifetimeMs) {
      this.pending.delete(token)
      this.clearPendingTimer(token)
      this.removeStageDirectory(pending.directory)
      throw new Error('La solicitud expiró. Vuelve a preparar la instalación.')
    }

    const currentHash = await getDirectoryIntegrityHash(pending.directory)
    if (currentHash !== pending.integrityHash) {
      throw new Error('Los archivos preparados cambiaron; cancela y vuelve a iniciar la instalación.')
    }
    const manifest = validateExtensionManifest(pending.directory, {
      ...(pending.expectedId ? { id: pending.expectedId } : {}),
      ...(pending.publicKey ? { publicKey: pending.publicKey } : {}),
      ...(pending.source === 'chrome-web-store' ? { fromWebStore: true } : {})
    })
    if (manifest.incompatibilities.length) {
      throw new Error(`No se puede instalar esta extensión: ${manifest.incompatibilities.join(' ')}`)
    }

    const oldIndex = pending.expectedId
      ? this.records.findIndex((record) => record.id === pending.expectedId)
      : -1
    const previousRecord = oldIndex >= 0 ? this.records[oldIndex] : undefined
    const previousPath = previousRecord
      ? this.getManagedPath(previousRecord.relativePath)
      : undefined
    const wasPreviousLoaded =
      previousRecord !== undefined &&
      this.browserSession.extensions.getExtension(previousRecord.id) !== null
    if (wasPreviousLoaded && previousRecord) {
      this.browserSession.extensions.removeExtension(previousRecord.id)
    }

    const finalDirectory = join(this.installedRoot, `install-${token}`)
    if (existsSync(finalDirectory)) {
      if (wasPreviousLoaded && previousRecord && previousPath) {
        await this.restorePreviousExtension(previousRecord, previousPath)
      }
      throw new Error('Ya existe una carpeta de instalación con este identificador interno.')
    }

    try {
      renameSync(pending.directory, finalDirectory)
    } catch (error) {
      if (wasPreviousLoaded && previousRecord && previousPath) {
        await this.restorePreviousExtension(previousRecord, previousPath)
      }
      throw error
    }
    const loadedBeforeInstall = new Set(
      this.browserSession.extensions.getAllExtensions().map((extension) => extension.id)
    )
    let loaded: Extension | undefined
    try {
      const extensionPath = this.getManagedPath(relative(this.root, finalDirectory))
      loaded = await this.browserSession.extensions.loadExtension(extensionPath, {
        allowFileAccess: false
      })
      if (pending.expectedId && loaded.id !== pending.expectedId) {
        throw new Error('El identificador cargado no coincide con el paquete verificado.')
      }
      const duplicateRecord = this.records.find((record) => record.id === loaded?.id)
      if (duplicateRecord && duplicateRecord !== previousRecord) {
        throw new Error('Esta extensión ya está registrada con otra instalación.')
      }

      const record: StoredExtension = {
        id: loaded.id,
        name: manifest.name,
        version: manifest.version,
        enabled: true,
        pinned: previousRecord?.pinned ?? false,
        pinnedOrder:
          previousRecord?.pinnedOrder ??
          this.records.reduce((highest, item) => Math.max(highest, item.pinnedOrder), -1) + 1,
        source: pending.source,
        signatureVerified: pending.signatureVerified,
        permissions: manifest.permissions,
        hostPermissions: manifest.hostPermissions,
        warnings: manifest.warnings,
        incompatibilities: manifest.incompatibilities,
        relativePath: relative(this.root, extensionPath),
        integrityHash: pending.integrityHash
      }
      const previousRecords = [...this.records]
      if (oldIndex >= 0) this.records.splice(oldIndex, 1, record)
      else this.records.push(record)
      try {
        this.persistRegistry()
      } catch (error) {
        this.records = previousRecords
        throw error
      }

      this.pending.delete(token)
      this.clearPendingTimer(token)
      if (previousPath && previousPath !== extensionPath) {
        try {
          this.removeManagedPath(previousRecord!.relativePath)
        } catch (error) {
          const warning = `No se pudo limpiar la versión anterior: ${error instanceof Error ? error.message : 'error de archivos'}.`
          record.warnings.push(warning)
          this.warnings.push(`${record.name}: ${warning}`)
          try {
            this.persistRegistry()
          } catch (persistError) {
            console.error('No se pudo guardar el aviso de limpieza de la extensión:', persistError)
          }
        }
      }
      return this.getPublicExtension(record)
    } catch (error) {
      if (
        loaded &&
        !loadedBeforeInstall.has(loaded.id) &&
        this.browserSession.extensions.getExtension(loaded.id)
      ) {
        this.browserSession.extensions.removeExtension(loaded.id)
      } else if (
        pending.expectedId &&
        !loadedBeforeInstall.has(pending.expectedId) &&
        this.browserSession.extensions.getExtension(pending.expectedId)
      ) {
        this.browserSession.extensions.removeExtension(pending.expectedId)
      }
      if (existsSync(finalDirectory)) renameSync(finalDirectory, pending.directory)
      if (wasPreviousLoaded && previousRecord && previousPath) {
        await this.restorePreviousExtension(previousRecord, previousPath)
      }
      throw error
    }
  }

  async cancelInstall(token: string): Promise<void> {
    if (this.committing.has(token)) {
      throw new Error('La instalación ya se está confirmando y no se puede cancelar.')
    }
    const pending = this.pending.get(token)
    if (!pending) return
    this.pending.delete(token)
    this.clearPendingTimer(token)
    this.removeStageDirectory(pending.directory)
  }

  async setEnabled(extensionId: string, enabled: boolean): Promise<BrowserExtensionInfo> {
    if (!extensionIdPattern.test(extensionId)) throw new Error('El identificador de extensión no es válido.')
    const record = this.records.find((item) => item.id === extensionId)
    if (!record) throw new Error('La extensión ya no está instalada.')
    if (typeof enabled !== 'boolean') throw new Error('El estado solicitado no es válido.')

    const path = this.getManagedPath(record.relativePath)
    const isLoaded = this.browserSession.extensions.getExtension(extensionId) !== null
    if (enabled === isLoaded && record.enabled === enabled) return this.getPublicExtension(record)
    if (!enabled) {
      if (isLoaded) {
        this.browserSession.extensions.removeExtension(extensionId)
      }
      const previous = record.enabled
      record.enabled = false
      record.error = undefined
      try {
        this.persistRegistry()
      } catch (error) {
        record.enabled = previous
        if (previous) await this.loadRecord(record, path)
        throw error
      }
      return this.getPublicExtension(record)
    }

    const previousEnabled = record.enabled
    const previousError = record.error
    try {
      const currentHash = await getDirectoryIntegrityHash(path)
      if (currentHash !== record.integrityHash) {
        throw new Error('Los archivos cambiaron desde la instalación; se rechazó su carga.')
      }
      const manifest = validateExtensionManifest(path, {
        ...(record.signatureVerified ? { id: record.id } : {})
      })
      record.incompatibilities = manifest.incompatibilities
      if (manifest.incompatibilities.length) {
        throw new Error(manifest.incompatibilities.join(' '))
      }
      if (manifest.id && manifest.id !== record.id) {
        throw new Error('El identificador del manifiesto no coincide con el registro.')
      }
      const loaded = await this.browserSession.extensions.loadExtension(path, {
        allowFileAccess: false
      })
      if (loaded.id !== record.id) {
        this.browserSession.extensions.removeExtension(loaded.id)
        throw new Error('Electron asignó un identificador distinto al registrado.')
      }
      record.enabled = true
      record.error = undefined
      try {
        this.persistRegistry()
      } catch (error) {
        this.browserSession.extensions.removeExtension(extensionId)
        record.enabled = previousEnabled
        record.error = previousError
        throw error
      }
      return this.getPublicExtension(record)
    } catch (error) {
      record.enabled = false
      record.error = error instanceof Error ? error.message : 'No se pudo activar la extensión.'
      this.persistRegistry()
      throw new Error(`No se pudo activar ${record.name}: ${record.error}`, { cause: error })
    }
  }

  async uninstall(extensionId: string): Promise<void> {
    if (!extensionIdPattern.test(extensionId)) throw new Error('El identificador de extensión no es válido.')
    const index = this.records.findIndex((item) => item.id === extensionId)
    if (index < 0) throw new Error('La extensión ya no está instalada.')
    const record = this.records[index]
    const path = this.getManagedPath(record.relativePath)
    const wasLoaded = this.browserSession.extensions.getExtension(extensionId) !== null
    if (wasLoaded) this.browserSession.extensions.removeExtension(extensionId)
    this.records.splice(index, 1)
    try {
      this.persistRegistry()
    } catch (error) {
      this.records.splice(index, 0, record)
      if (wasLoaded) await this.loadRecord(record, path)
      throw error
    }
    this.removeManagedPath(record.relativePath)
  }

  private async createPending(
    token: string,
    directory: string,
    source: BrowserExtensionSource,
    manifest: ValidatedExtensionManifest,
    signatureVerified: boolean,
    publicKey?: Buffer
  ): Promise<PendingExtension> {
    const integrityHash = await getDirectoryIntegrityHash(directory)
    const pending: PendingExtension = {
      token,
      directory,
      integrityHash,
      source,
      ...(manifest.id ? { expectedId: manifest.id } : {}),
      ...(publicKey ? { publicKey } : {}),
      signatureVerified,
      manifest,
      createdAt: Date.now()
    }
    this.pending.set(token, pending)
    this.schedulePendingExpiry(token)
    return pending
  }

  private schedulePendingExpiry(token: string): void {
    const timer = setTimeout(() => {
      if (this.committing.has(token)) {
        this.schedulePendingExpiry(token)
        return
      }
      void this.cancelInstall(token).catch((error: unknown) => {
        console.error(`No se pudo limpiar la instalación pendiente ${token}:`, error)
      })
    }, stageLifetimeMs)
    timer.unref()
    this.pendingTimers.set(token, timer)
  }

  private clearPendingTimer(token: string): void {
    const timer = this.pendingTimers.get(token)
    if (timer) clearTimeout(timer)
    this.pendingTimers.delete(token)
  }

  private async stageCrxPackage(
    packageBuffer: Buffer,
    source: 'chrome-web-store' | 'local-crx',
    verified: ReturnType<typeof verifyCrx3>,
    fromWebStore: boolean,
    onProgress: ProgressHandler,
    token = randomUUID(),
    directory = join(this.stagingRoot, token)
  ): Promise<StagedBrowserExtension> {
    if (packageBuffer.length > maximumPackageBytes) {
      throw new Error('El paquete CRX supera el tamaño máximo permitido.')
    }
    mkdirSync(directory, { recursive: false, mode: 0o700 })
    try {
      onProgress({ phase: 'Extrayendo el paquete verificado…', receivedBytes: 0, totalBytes: 0 })
      await extractExtensionArchive(verified.archive, directory)
      onProgress({ phase: 'Revisando manifest.json y permisos…', receivedBytes: 0, totalBytes: 0 })
      const manifest = validateExtensionManifest(directory, {
        id: verified.extensionId,
        publicKey: verified.publicKey,
        ...(fromWebStore ? { fromWebStore: true } : {})
      })
      if (source === 'local-crx') {
        manifest.warnings.unshift(
          'Firma CRX3 válida, pero el paquete fue elegido localmente; la firma no confirma que provenga de Chrome Web Store.'
        )
      }
      const pending = await this.createPending(
        token,
        directory,
        source,
        manifest,
        true,
        verified.publicKey
      )
      return toStagedExtension(pending)
    } catch (error) {
      this.removeStageDirectory(directory)
      throw error
    }
  }

  private downloadFromWebStore(extensionId: string, onProgress: ProgressHandler): Promise<Buffer> {
    const endpoint = new URL('https://clients2.google.com/service/update2/crx')
    endpoint.searchParams.set('response', 'redirect')
    endpoint.searchParams.set('prod', 'chromium')
    endpoint.searchParams.set('prodversion', process.versions.chrome ?? '0')
    endpoint.searchParams.set('acceptformat', 'crx3')
    endpoint.searchParams.set('x', `id=${extensionId}&installsource=ondemand&uc`)
    return new Promise<Buffer>((resolveDownload, rejectDownload) => {
      const request = net.request({
        url: endpoint.toString(),
        method: 'GET',
        session: this.browserSession,
        credentials: 'omit',
        redirect: 'manual',
        headers: {
          Accept: 'application/x-chrome-extension, application/octet-stream;q=0.9, */*;q=0.8'
        }
      })
      const chunks: Buffer[] = []
      let receivedBytes = 0
      let redirects = 0
      let settled = false
      let declaredLength = 0

      const fail = (error: Error): void => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        request.abort()
        rejectDownload(error)
      }
      const timeout = setTimeout(
        () => fail(new Error('La descarga de Chrome Web Store tardó demasiado.')),
        120_000
      )
      timeout.unref()

      request.on('redirect', (_statusCode, _method, redirectUrl) => {
        let target: URL
        try {
          target = new URL(redirectUrl)
        } catch (error) {
          fail(new Error('Chrome Web Store devolvió una redirección no válida.', { cause: error }))
          return
        }
        redirects += 1
        if (redirects > maximumRedirects) {
          fail(new Error('Se superó el número máximo de redirecciones.'))
          return
        }
        if (!isTrustedStoreDownloadUrl(target)) {
          fail(new Error('La descarga intentó salir de los servidores HTTPS autorizados.'))
          return
        }
        request.followRedirect()
      })

      request.on('response', (response) => {
        if (response.statusCode !== 200) {
          fail(new Error(`Chrome Web Store no entregó el paquete (HTTP ${response.statusCode}).`))
          return
        }
        const contentLength = response.headers['content-length']
        const lengthText = Array.isArray(contentLength) ? contentLength[0] : contentLength
        if (lengthText !== undefined) {
          declaredLength = Number(lengthText)
          if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
            fail(new Error('Chrome Web Store devolvió un tamaño de paquete no válido.'))
            return
          }
          if (declaredLength > maximumPackageBytes) {
            fail(new Error('El paquete de Chrome Web Store supera el tamaño máximo permitido.'))
            return
          }
        }

        response.on('data', (chunk) => {
          if (settled) return
          receivedBytes += chunk.byteLength
          if (receivedBytes > maximumPackageBytes) {
            fail(new Error('El paquete de Chrome Web Store supera el tamaño máximo permitido.'))
            return
          }
          chunks.push(chunk)
          onProgress({
            phase: 'Descargando desde Chrome Web Store…',
            receivedBytes,
            totalBytes: declaredLength
          })
        })
        response.on('error', (error) => {
          fail(new Error('Falló la transferencia del paquete desde Chrome Web Store.', { cause: error }))
        })
        response.on('aborted', () => {
          fail(new Error('Chrome Web Store interrumpió la descarga del paquete.'))
        })
        response.on('end', () => {
          if (settled) return
          if (declaredLength && receivedBytes !== declaredLength) {
            fail(new Error('La descarga de Chrome Web Store quedó incompleta.'))
            return
          }
          settled = true
          clearTimeout(timeout)
          resolveDownload(Buffer.concat(chunks, receivedBytes))
        })
      })
      request.on('error', (error) => {
        fail(new Error('No se pudo descargar desde Chrome Web Store.', { cause: error }))
      })
      request.end()
    })
  }

  private readRegistry(): StoredExtension[] {
    if (!existsSync(this.registryPath)) return []
    const parsed: unknown = JSON.parse(readFileSync(this.registryPath, 'utf8'))
    if (typeof parsed !== 'object' || parsed === null || !('extensions' in parsed)) {
      throw new Error('El formato del registro no es válido.')
    }
    if (!Array.isArray(parsed.extensions)) throw new Error('El registro de extensiones no es una lista.')
    const validRecords: StoredExtension[] = []
    for (const candidate of parsed.extensions) {
      if (!isStoredExtension(candidate)) {
        this.warnings.push('Se ignoró una entrada inválida del registro de extensiones.')
        continue
      }
      try {
        this.getManagedPath(candidate.relativePath)
        validRecords.push({
          ...candidate,
          incompatibilities: candidate.incompatibilities ?? [],
          pinned: candidate.pinned ?? false,
          pinnedOrder: candidate.pinnedOrder ?? validRecords.length
        })
      } catch {
        this.warnings.push(`Se ignoró una ruta insegura del registro para ${candidate.id}.`)
      }
    }
    return validRecords
  }

  private getPublicExtension(record: StoredExtension): BrowserExtensionInfo {
    try {
      const manifest = this.readManifest(record)
      return {
        ...toPublicExtension(record),
        hasPopup: Boolean(this.getPageResource(record, manifest, 'popup')),
        hasOptionsPage: Boolean(this.getPageResource(record, manifest, 'options'))
      }
    } catch (error) {
      return {
        ...toPublicExtension(record),
        error:
          record.error ??
          `No se pudo leer el manifiesto: ${error instanceof Error ? error.message : 'archivo inválido'}.`,
        hasPopup: false,
        hasOptionsPage: false
      }
    }
  }

  private readManifest(record: StoredExtension): Record<string, unknown> {
    const extensionPath = this.getManagedPath(record.relativePath)
    const manifestPath = join(extensionPath, 'manifest.json')
    const manifestInfo = lstatSync(manifestPath)
    const realInstalledPath = realpathSync(this.installedRoot)
    const realExtensionPath = realpathSync(extensionPath)
    if (
      !manifestInfo.isFile() ||
      manifestInfo.isSymbolicLink() ||
      manifestInfo.size <= 0 ||
      manifestInfo.size > 2 * 1024 * 1024 ||
      !isWithinDirectory(realInstalledPath, realExtensionPath) ||
      !isWithinDirectory(realExtensionPath, realpathSync(manifestPath))
    ) {
      throw new Error(`El manifiesto de ${record.name} no es válido.`)
    }
    const manifest = asRecord(JSON.parse(readFileSync(manifestPath, 'utf8')))
    if (!manifest) throw new Error(`El manifiesto de ${record.name} no es válido.`)
    return manifest
  }

  private getPageResource(
    record: StoredExtension,
    manifest: Record<string, unknown>,
    page: 'popup' | 'options'
  ): { filePath: string; url: string } | undefined {
    const action = asRecord(manifest.action)
    const browserAction = asRecord(manifest.browser_action)
    const optionsUi = asRecord(manifest.options_ui)
    const resource =
      page === 'popup'
        ? (action?.default_popup ?? browserAction?.default_popup)
        : (optionsUi?.page ?? manifest.options_page)
    if (typeof resource !== 'string' || !resource.trim()) return undefined
    const resolved = this.resolveManifestResource(record, resource)
    return resolved && ['.html', '.htm'].includes(extname(resolved.filePath).toLowerCase())
      ? resolved
      : undefined
  }

  private resolveManifestResource(
    record: StoredExtension,
    resourceName: string
  ): { filePath: string; url: string } | undefined {
    const delimiter = resourceName.search(/[?#]/)
    const rawPath = delimiter < 0 ? resourceName : resourceName.slice(0, delimiter)
    const suffix = delimiter < 0 ? '' : resourceName.slice(delimiter)
    let decodedPath: string
    try {
      decodedPath = decodeURIComponent(rawPath)
    } catch {
      return undefined
    }
    if (
      !decodedPath ||
      decodedPath.startsWith('/') ||
      decodedPath.includes('\\') ||
      decodedPath.includes('\0') ||
      /[\r\n\\]/.test(suffix)
    ) {
      return undefined
    }
    const rawSegments = decodedPath.split('/')
    if (rawSegments.some((segment) => !segment || segment === '..' || segment.includes(':'))) {
      return undefined
    }
    const segments = rawSegments.filter((segment) => segment !== '.')
    if (!segments.length) return undefined
    const extensionPath = this.getManagedPath(record.relativePath)
    const filePath = resolve(extensionPath, ...segments)
    if (!isWithinDirectory(extensionPath, filePath) || !existsSync(filePath)) return undefined
    const fileInfo = lstatSync(filePath)
    if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) return undefined
    const realExtensionPath = realpathSync(extensionPath)
    const realFilePath = realpathSync(filePath)
    if (
      !isWithinDirectory(realpathSync(this.installedRoot), realExtensionPath) ||
      !isWithinDirectory(realExtensionPath, realFilePath)
    ) {
      return undefined
    }

    const encodedPath = segments.map((segment) => encodeURIComponent(segment)).join('/')
    let url: URL
    try {
      url = new URL(`chrome-extension://${record.id}/${encodedPath}${suffix}`)
    } catch {
      return undefined
    }
    if (
      url.protocol !== 'chrome-extension:' ||
      url.hostname !== record.id ||
      url.username ||
      url.password ||
      url.port
    ) {
      return undefined
    }
    return { filePath: realFilePath, url: url.toString() }
  }

  private getIconDataUrl(
    record: StoredExtension,
    manifest: Record<string, unknown>
  ): string | undefined {
    const action = asRecord(manifest.action)
    const browserAction = asRecord(manifest.browser_action)
    const iconPaths = [
      ...getIconPaths(action?.default_icon),
      ...getIconPaths(browserAction?.default_icon),
      ...getIconPaths(manifest.icons)
    ]
    const mimeTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.ico': 'image/x-icon'
    }
    for (const iconPath of iconPaths) {
      const resource = this.resolveManifestResource(record, iconPath)
      if (!resource) continue
      const mimeType = mimeTypes[extname(resource.filePath).toLowerCase()]
      if (!mimeType) continue
      const size = statSync(resource.filePath).size
      if (size <= 0 || size > 512 * 1024) continue
      return `data:${mimeType};base64,${readFileSync(resource.filePath).toString('base64')}`
    }
    return undefined
  }

  private persistRegistry(): void {
    if (!this.registryReadable) {
      throw new Error('No se puede reemplazar un registro de extensiones ilegible.')
    }
    const temporaryPath = join(this.root, `registry-${randomUUID()}.tmp`)
    writeFileSync(temporaryPath, JSON.stringify({ version: 1, extensions: this.records }), {
      mode: 0o600
    })
    renameSync(temporaryPath, this.registryPath)
  }

  private getManagedPath(relativePath: string): string {
    if (isAbsolute(relativePath)) throw new Error('La ruta registrada de la extensión no es relativa.')
    const path = resolve(this.root, relativePath)
    if (!isWithinDirectory(this.root, path) || !isWithinDirectory(this.installedRoot, path)) {
      throw new Error('La ruta de la extensión está fuera del directorio administrado.')
    }
    return path
  }

  private async verifyRecordIntegrity(record: StoredExtension): Promise<void> {
    const path = this.getManagedPath(record.relativePath)
    if ((await getDirectoryIntegrityHash(path)) !== record.integrityHash) {
      throw new Error('Los archivos de la extensión cambiaron; se rechazó abrir su página.')
    }
  }

  private removeManagedPath(relativePath: string): void {
    const path = this.getManagedPath(relativePath)
    rmSync(path, { recursive: true, force: true })
  }

  private removeStageDirectory(directory: string): void {
    const path = resolve(directory)
    if (isWithinDirectory(this.stagingRoot, path)) rmSync(path, { recursive: true, force: true })
  }

  private async loadRecord(record: StoredExtension, path: string): Promise<void> {
    const loaded = await this.browserSession.extensions.loadExtension(path, {
      allowFileAccess: false
    })
    if (loaded.id !== record.id) {
      this.browserSession.extensions.removeExtension(loaded.id)
      throw new Error('No se pudo restaurar la extensión anterior.')
    }
  }

  private async restorePreviousExtension(
    record: StoredExtension,
    path: string
  ): Promise<void> {
    try {
      await this.loadRecord(record, path)
    } catch (error) {
      record.enabled = false
      record.error = `No se pudo restaurar tras el reemplazo: ${error instanceof Error ? error.message : 'falló la carga'}.`
      this.persistRegistry()
      this.warnings.push(`${record.name}: ${record.error}`)
    }
  }
}
