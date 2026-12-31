import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  net,
  protocol,
  safeStorage,
  screen,
  session,
  WebContents,
  WebContentsView
} from 'electron'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs'
import { isAbsolute, join, relative, resolve } from 'path'
import { hostname } from 'os'
import { pathToFileURL } from 'url'
import { electronApp, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type {
  BrowserBounds,
  BrowserViewportBounds,
  BrowserDownload,
  AdBlockSettings,
  AdBlockStatus,
  BrowserAutofillEntry,
  BrowserImportCategory,
  BrowserImportRequest,
  BrowserImportResult,
  BrowserHistoryItem,
  BrowserActivityEvent,
  BrowserActivityType,
  BrowserDevice,
  BrowserDevicePlatform,
  BrowserHistoryDeviceStatus,
  BrowserHistoryNavigationSyncStatus,
  BrowserHistoryQuery,
  BrowserHomeBackground,
  SavedTabGroupsBarDisplay,
  CinematicLightingRenderer,
  BrowserHomeShortcut,
  BrowserOrganization,
  BrowserWorkspace,
  BrowserWorkspaceInput,
  BrowserWorkspaceSnapshot,
  BrowserSearchEngine,
  BrowserSearchSettings,
  BrowserAppearanceSettings,
  BrowserSearchSuggestion,
  BrowserSourceId,
  BrowserTab,
  BrowserUpdateState,
  AutoplayMode,
  ElectronRegistrationResult,
  ElectronAuthUpdate,
  ElectronAuthUser,
  SiteCertificateError,
  SiteCookieInfo,
  SiteInfo,
  SitePermission,
  HomeDynamicWallpaper,
  HomeTabPlaybackActivity,
  HomeWallpaperPlaybackPosition,
  HomePresentationSettings,
  HomePresentationState,
  SavedTabGroup,
  TabGroup,
  TabGroupColor
} from '../preload/types'
import {
  isCinematicLightingState,
  isCinematicLightingUrl,
  type CinematicLightingState
} from '../shared/cinematic-lighting'
import {
  BUILTIN_SEARCH_ENGINES,
  buildSearchUrl,
  DEFAULT_SEARCH_ENGINE_ID,
  getSearchSettings,
  mergeSearchEngines,
  normalizeSearchTemplate,
  resolveSearchEngineId
} from '../shared/search-engines'
import { detectBrowserProfiles } from './services/browser-import/profile-detector'
import {
  detectBrowserInstallations,
  getDetectedBrowserSources
} from './services/browser-import/browser-detector'
import { importBrowserData, previewBrowserImport } from './services/browser-import/import-manager'
import { ExtensionManager } from './services/extensions/extension-manager'
import { ExtensionPopupManager } from './services/extensions/extension-popup-manager'
import { AdBlockerManager } from './services/adblock/ad-blocker-manager'
import { BrowserHistoryStore, type BrowserHistoryVisit } from './services/browser-history-store'
import { HomePresentationStore } from './services/home-presentation-store'
import { PersistentYoutubePlaybackManager } from './services/persistent-youtube-playback'
import { AutoUpdaterService } from './services/auto-updater'
import {
  ElectronAuthService,
  type BrowserHistoryDeviceInfo,
  type BrowserHistorySyncEvent,
  type BrowserTabGroupsSyncRequest,
  type RemoteHistoryEvent
} from './services/electron-auth'

interface TabRecord {
  state: BrowserTab
  view?: WebContentsView
  cinematicLightingState?: CinematicLightingState
  failedNavigationUrl?: string
  errorPageUrl?: string
  historyVisitId?: string
  historyEntryIndex?: number
  historyVisitUrl?: string
  lastTimelineNavigationUrl?: string
  restoringTimelineNavigation?: boolean
  timelineNavigationSource?: 'manual' | 'automatic'
  timelineNavigationSourceTimer?: NodeJS.Timeout
  restoringTimelineUrl?: string
  reloadingTimelineNavigation?: boolean
  manualReloadPending?: boolean
}

interface WindowSession {
  window: BrowserWindow
  restoreId: string
  workspaceContextId: string
  workspaceId: string | null
  historySessionId: string
  historyWindowId: string
  tabs: Map<string, TabRecord>
  groups: TabGroup[]
  savedGroups: SavedTabGroup[]
  activeTabId: string
  playerFullscreenTabId: string | null
  viewport: BrowserBounds
  viewportOverlay: boolean
  downloads: BrowserDownload[]
  autoplayMode: AutoplayMode
  searchEngines: BrowserSearchEngine[]
  defaultSearchEngineId: string | null
  homeUrl: string
  homeBookmarks: BrowserHomeShortcut[]
  homeBackground: BrowserHomeBackground
  lastHomeTabId?: string
  homePlaybackActivationId: number
  wallpaperPlaybackByTab: Map<string, HomeWallpaperPlaybackPosition>
  sharedWallpaperPlayback: HomeWallpaperPlaybackPosition | null
  persistentYoutubePlayer: PersistentYoutubePlaybackManager
}

type SitePermissionSettings = Partial<Record<SitePermission, boolean>>

interface CertificateFailure {
  origin: string
  details: SiteCertificateError
}

const HOME_URL = 'navegador://home'
const SETTINGS_URL = 'navegador://settings'
const PERSISTENT_YOUTUBE_PLAYER_URL = `${HOME_URL}?persistent-wallpaper-player=1`
const YOUTUBE_APP_REFERRER = 'https://com.navegador.desktop/'
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
let currentHomeBackground: BrowserHomeBackground = 'blue'
let currentSavedTabGroupsBarDisplay: SavedTabGroupsBarDisplay = 'home'
let currentCinematicLightingRenderer: CinematicLightingRenderer = 'css'
const sessions = new Map<number, WindowSession>()
let activeBrowserHistorySessionId: string | undefined
const persistedWindows = new Map<string, PersistedWindowState>()
const sessionCookieStatePath = (): string =>
  join(app.getPath('userData'), 'browser-session-cookies.enc')
let sessionCookieSaveTimer: NodeJS.Timeout | undefined
let sessionCookieSaveQueue: Promise<void> = Promise.resolve()
let sessionCookieQuitFlushStarted = false
let sessionHistoryQuitFlushStarted = false
const viewOwners = new Map<number, WindowSession>()
const sitePermissions = new Map<string, SitePermissionSettings>()
const certificateFailures = new Map<number, CertificateFailure>()
const validatedOrigins = new Map<number, string>()
const groupColors: TabGroupColor[] = [
  'gray',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan'
]
const defaultAutoplayMode: AutoplayMode = 'require-interaction'
const autoplayPolicies: Record<
  AutoplayMode,
  'no-user-gesture-required' | 'document-user-activation-required' | 'user-gesture-required'
> = {
  'allow-all': 'no-user-gesture-required',
  'allow-muted': 'document-user-activation-required',
  'require-interaction': 'user-gesture-required'
}
let currentAutoplayMode: AutoplayMode = defaultAutoplayMode
let currentSearchEngines: BrowserSearchEngine[] = getSearchSettings(
  mergeSearchEngines(BUILTIN_SEARCH_ENGINES),
  DEFAULT_SEARCH_ENGINE_ID
).searchEngines
let currentDefaultSearchEngineId: string | null = DEFAULT_SEARCH_ENGINE_ID
let currentHomeUrl = ''
const defaultAppearanceSettings: BrowserAppearanceSettings = {
  profile: 'normal',
  tabBarHeight: 36,
  navigationBarHeight: 42,
  iconSize: 16,
  spacing: 8,
  buttonSize: 32
}
let currentAppearanceSettings: BrowserAppearanceSettings = { ...defaultAppearanceSettings }
const defaultAdBlockSettings: AdBlockSettings = { network: true, cosmetic: true, advanced: true }
let currentAdBlockSettings: AdBlockSettings = { ...defaultAdBlockSettings }
let extensionManager: ExtensionManager | undefined
let extensionPopupManager: ExtensionPopupManager | undefined
let adBlockerManager: AdBlockerManager | undefined
let browserHistoryStore: BrowserHistoryStore | undefined
let homePresentationStore: HomePresentationStore | undefined
let autoUpdaterService: AutoUpdaterService | undefined
let electronAuthService: ElectronAuthService | undefined
let browserHistorySyncError: string | undefined
let browserHistoryNavigationSync: BrowserHistoryNavigationSyncStatus & { eventId?: string } = {
  state: 'not_detected'
}
let browserHistorySyncTask: Promise<void> | undefined
let browserTabGroupsSyncTask: Promise<void> | undefined
let browserHistoryDeviceRegistrationTask: Promise<void> | undefined
let browserHistoryClearTask: Promise<void> | undefined
let browserHistoryQuitting = false
let activeBrowserHistorySession: WindowSession | undefined
let queuedJBrowserCallback: string | null = null
let jBrowserProtocolRegistered = false

const portableExecutableDirectory = process.env['PORTABLE_EXECUTABLE_DIR']
if (app.isPackaged && portableExecutableDirectory) {
  const portableDataDirectory = resolve(portableExecutableDirectory, 'Navegador-data')
  mkdirSync(portableDataDirectory, { recursive: true })
  app.setPath('userData', portableDataDirectory)
  app.setPath('sessionData', portableDataDirectory)
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) app.quit()

function registerJBrowserProtocolClient(): void {
  let registered: boolean
  if (process.defaultApp && process.argv[1]) {
    registered = app.setAsDefaultProtocolClient('jbrowser', process.execPath, [
      resolve(process.argv[1])
    ])
  } else {
    registered = app.setAsDefaultProtocolClient('jbrowser')
  }
  jBrowserProtocolRegistered = registered
  if (!registered) {
    console.error('No se pudo registrar el protocolo jbrowser para el retorno de autenticación.')
  }
}

function broadcastElectronAuthUpdate(update: ElectronAuthUpdate): void {
  if (update.user && electronAuthService && browserHistoryStore) {
    const registrationTask = electronAuthService
      .registerHistoryDevice(
        getHistoryDeviceInfo(browserHistoryStore.getInstallationId()),
        browserHistoryStore.isInteractionTrackingEnabled()
      )
      .then(() => {
        browserHistorySyncError = undefined
        broadcastHistoryUpdated()
        for (const browserSession of sessions.values()) {
          void synchronizeTabGroups(browserSession)
        }
      })

    browserHistoryDeviceRegistrationTask = registrationTask
    void registrationTask.catch((error: unknown) => {
      browserHistorySyncError =
        error instanceof Error ? error.message : 'No se pudo asociar el dispositivo al historial.'
      console.error('No se pudo asociar este dispositivo al historial de la cuenta:', error)
      broadcastHistoryUpdated()
    })
  }
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('home:auth:changed', update)
    }
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (contents && !contents.isDestroyed() && isHomeUrl(contents.getURL())) {
        contents.send('home:auth:changed', update)
      }
    }
  }
  broadcastSavedTabGroupsUpdated()
}

function handleJBrowserCallback(callbackUrl: string): void {
  if (!callbackUrl.startsWith('jbrowser:')) return
  if (!electronAuthService) {
    queuedJBrowserCallback = callbackUrl
    return
  }
  void electronAuthService
    .completeGoogleSignIn(callbackUrl)
    .then(broadcastElectronAuthUpdate)
    .catch((cause: unknown) => {
      const message = cause instanceof Error ? cause.message : 'No se pudo completar el acceso.'
      let user: ElectronAuthUser | null = null
      try {
        user = electronAuthService?.getUser() ?? null
      } catch (readError) {
        const readMessage =
          readError instanceof Error ? readError.message : 'No se pudo leer la sesión guardada.'
        broadcastElectronAuthUpdate({ user, error: `${message} ${readMessage}` })
        return
      }
      broadcastElectronAuthUpdate({ user, error: message })
    })
}

app.on('open-url', (event, callbackUrl) => {
  event.preventDefault()
  handleJBrowserCallback(callbackUrl)
})

app.on('second-instance', (_event, commandLine) => {
  const callbackUrl = commandLine.find((argument) => argument.startsWith('jbrowser:'))
  if (callbackUrl) handleJBrowserCallback(callbackUrl)
  const window = BrowserWindow.getAllWindows()[0]
  if (window) {
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
})

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'navegador',
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true }
  }
])

interface PersistedWindowState {
  id: string
  workspaceContextId?: string
  workspaceId?: string | null
  tabs: BrowserTab[]
  groups: TabGroup[]
  savedGroups: SavedTabGroup[]
  activeTabId: string
}

interface PersistedBrowserState {
  tabs: BrowserTab[]
  groups: TabGroup[]
  savedGroups?: SavedTabGroup[]
  activeTabId: string
  autoplayMode: AutoplayMode
  adBlockSettings: AdBlockSettings
  searchEngines: BrowserSearchEngine[]
  defaultSearchEngineId: string | null
  homeUrl: string
  savedTabGroupsBarDisplay?: SavedTabGroupsBarDisplay
  cinematicLightingRenderer?: CinematicLightingRenderer
  appearanceSettings?: BrowserAppearanceSettings
  windows: PersistedWindowState[]
}

function getOrganization(session: WindowSession): BrowserOrganization {
  const tabs = [...session.tabs.values()].map(({ state }) => ({ ...state }))
  const groups = session.groups.map((group) => ({
    ...group,
    tabIds: tabs.filter((tab) => tab.groupId === group.id).map((tab) => tab.id)
  }))
  return {
    tabs,
    groups,
    activeTabId: session.activeTabId,
    workspaceId: session.workspaceId,
    workspaceContextId: session.workspaceContextId,
    autoplayMode: session.autoplayMode,
    adBlockSettings: currentAdBlockSettings,
    searchEngines: session.searchEngines,
    defaultSearchEngineId: session.defaultSearchEngineId,
    homeUrl: session.homeUrl
  }
}

function isAutoplayMode(value: unknown): value is AutoplayMode {
  return value === 'allow-all' || value === 'allow-muted' || value === 'require-interaction'
}

function isAppearanceSettings(value: unknown): value is BrowserAppearanceSettings {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  const limits: Record<string, [number, number]> = {
    tabBarHeight: [30, 48],
    navigationBarHeight: [36, 56],
    iconSize: [12, 22],
    spacing: [0, 16],
    buttonSize: [24, 40]
  }
  return (
    ['compact', 'normal', 'comfortable', 'custom'].includes(String(candidate.profile)) &&
    Object.entries(limits).every(
      ([key, [min, max]]) =>
        typeof candidate[key] === 'number' &&
        Number.isInteger(candidate[key]) &&
        (candidate[key] as number) >= min &&
        (candidate[key] as number) <= max
    )
  )
}

const sitePermissionNames: SitePermission[] = [
  'camera',
  'microphone',
  'location',
  'notifications',
  'popups',
  'automaticDownloads'
]

function getWebOrigin(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    return url.origin
  } catch {
    return undefined
  }
}

function getSitePermissionDefault(permission: SitePermission): boolean {
  return permission === 'popups' || permission === 'automaticDownloads'
}

function getSitePermission(origin: string, permission: SitePermission): boolean {
  return sitePermissions.get(origin)?.[permission] ?? getSitePermissionDefault(permission)
}

function persistSitePermissions(): void {
  const statePath = join(app.getPath('userData'), 'site-permissions.json')
  const temporaryPath = join(app.getPath('userData'), `site-permissions-${process.pid}.tmp`)
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(temporaryPath, JSON.stringify(Object.fromEntries(sitePermissions)), 'utf8')
    renameSync(temporaryPath, statePath)
  } catch (error) {
    console.error('No se pudieron guardar los permisos de sitios:', error)
    throw new Error('No se pudieron guardar los permisos de sitios.', { cause: error })
  }
}

function restoreSitePermissions(): void {
  const statePath = join(app.getPath('userData'), 'site-permissions.json')
  if (!existsSync(statePath)) return

  try {
    const parsed: unknown = JSON.parse(readFileSync(statePath, 'utf8'))
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('El archivo de permisos de sitios no tiene un formato válido.')
    }

    for (const [origin, value] of Object.entries(parsed)) {
      if (getWebOrigin(origin) !== origin || typeof value !== 'object' || value === null) continue
      const settings: SitePermissionSettings = {}
      for (const [permission, allowed] of Object.entries(value)) {
        if (
          sitePermissionNames.includes(permission as SitePermission) &&
          typeof allowed === 'boolean'
        ) {
          settings[permission as SitePermission] = allowed
        }
      }
      sitePermissions.set(origin, settings)
    }
  } catch (error) {
    console.error('No se pudieron restaurar los permisos de sitios:', error)
  }
}

function getElectronSitePermission(
  permission: string,
  mediaType?: string
): SitePermission | undefined {
  if (permission === 'geolocation' || permission === 'geolocation-approximate') return 'location'
  if (permission === 'notifications') return 'notifications'
  if (permission === 'media') {
    if (mediaType === 'video') return 'camera'
    if (mediaType === 'audio') return 'microphone'
  }
  return undefined
}

function registerSitePermissionHandlers(): void {
  const browserSession = session.defaultSession
  browserSession.setPermissionCheckHandler((_contents, permission, requestingOrigin, details) => {
    const sitePermission = getElectronSitePermission(permission, details.mediaType)
    const origin = getWebOrigin(details.securityOrigin ?? requestingOrigin)
    return Boolean(sitePermission && origin && getSitePermission(origin, sitePermission))
  })
  browserSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const mediaTypes = 'mediaTypes' in details ? details.mediaTypes : undefined
    const sitePermission =
      permission === 'media' ? undefined : getElectronSitePermission(permission)
    const requestingUrl =
      ('requestingUrl' in details ? details.requestingUrl : undefined) ||
      ('securityOrigin' in details ? details.securityOrigin : undefined) ||
      contents.getURL()
    const origin = getWebOrigin(requestingUrl)
    if (!origin) {
      callback(false)
      return
    }

    if (permission === 'media') {
      const allowed =
        mediaTypes?.length &&
        mediaTypes.every((mediaType) => {
          const requestedPermission = getElectronSitePermission(permission, mediaType)
          return requestedPermission && getSitePermission(origin, requestedPermission)
        })
      callback(Boolean(allowed))
      return
    }
    callback(Boolean(sitePermission && getSitePermission(origin, sitePermission)))
  })
}

async function getSiteInfo(owner: WindowSession, tabId: string): Promise<SiteInfo> {
  const tab = owner.tabs.get(tabId)
  if (!tab) throw new Error('La pestaña ya no está disponible.')
  const contents = tab.view?.webContents
  if (contents?.isDestroyed()) throw new Error('La pestaña ya no está disponible.')

  const urlValue = contents?.getURL() || tab.state.url
  let parsedUrl: URL
  try {
    parsedUrl = new URL(urlValue)
  } catch {
    throw new Error('No se pudo determinar la dirección actual del sitio.')
  }

  const origin = getWebOrigin(urlValue) ?? ''
  const failure = contents ? certificateFailures.get(contents.id) : undefined
  const certificateError = failure && failure.origin === origin ? failure.details : undefined
  const connectionState: SiteInfo['connectionState'] =
    parsedUrl.protocol === 'https:'
      ? certificateError
        ? 'certificate-error'
        : contents && validatedOrigins.get(contents.id) === origin
          ? 'secure'
          : 'unknown'
      : parsedUrl.protocol === 'http:'
        ? 'not-secure'
        : 'internal'

  let cookies: SiteCookieInfo[] = []
  if (origin && contents) {
    const storedCookies = await contents.session.cookies.get({ url: origin })
    cookies = storedCookies.map((cookie) => ({
      name: cookie.name,
      domain: cookie.domain ?? parsedUrl.hostname,
      secure: cookie.secure ?? false,
      httpOnly: cookie.httpOnly ?? false,
      session: cookie.session ?? false
    }))
  }

  const permissions = Object.fromEntries(
    sitePermissionNames.map((permission) => [
      permission,
      origin ? getSitePermission(origin, permission) : getSitePermissionDefault(permission)
    ])
  ) as Record<SitePermission, boolean>

  return {
    tabId,
    url: urlValue,
    origin,
    domain: parsedUrl.hostname || parsedUrl.host,
    protocol: parsedUrl.protocol.replace(/:$/, ''),
    connectionState,
    ...(certificateError ? { certificateError } : {}),
    permissions,
    cookies,
    otherSiteDataCanBeCleared: Boolean(origin && contents)
  }
}

function isAdBlockSettings(value: unknown): value is AdBlockSettings {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<AdBlockSettings>
  return (
    typeof candidate.network === 'boolean' &&
    typeof candidate.cosmetic === 'boolean' &&
    typeof candidate.advanced === 'boolean'
  )
}

function isBrowserBounds(value: unknown): value is BrowserBounds {
  if (typeof value !== 'object' || value === null) return false
  const bounds = value as Partial<BrowserBounds>
  return (
    typeof bounds.x === 'number' &&
    Number.isFinite(bounds.x) &&
    typeof bounds.y === 'number' &&
    Number.isFinite(bounds.y) &&
    typeof bounds.width === 'number' &&
    Number.isFinite(bounds.width) &&
    typeof bounds.height === 'number' &&
    Number.isFinite(bounds.height)
  )
}

function persistSession(session: WindowSession): void {
  if (session.tabs.size === 0 && session.savedGroups.length === 0) {
    persistedWindows.delete(session.restoreId)
  } else {
    const organization = getOrganization(session)
    persistedWindows.set(session.restoreId, {
      id: session.restoreId,
      workspaceContextId: session.workspaceContextId,
      workspaceId: session.workspaceId,
      tabs: organization.tabs.map((tab) => ({
        ...tab,
        audioPlaying: false,
        faviconCandidates: undefined
      })),
      groups: organization.groups,
      savedGroups: session.savedGroups,
      activeTabId: organization.activeTabId
    })
  }

  persistBrowserState(session)
}

function persistBrowserState(session?: WindowSession): void {
  const windows = [...persistedWindows.values()]
  if (windows.length === 0) return
  try {
    const userDataPath = app.getPath('userData')
    mkdirSync(userDataPath, { recursive: true })
    const statePath = join(userDataPath, 'browser-state.json')
    const temporaryPath = join(userDataPath, `browser-state-${process.pid}.tmp`)
    const organization = session ? getOrganization(session) : undefined
    const state: PersistedBrowserState = {
      tabs: windows[0].tabs,
      groups: windows[0].groups,
      activeTabId: windows[0].activeTabId,
      autoplayMode: organization?.autoplayMode ?? currentAutoplayMode,
      adBlockSettings: organization?.adBlockSettings ?? currentAdBlockSettings,
      searchEngines: organization?.searchEngines ?? currentSearchEngines,
      defaultSearchEngineId: organization?.defaultSearchEngineId ?? currentDefaultSearchEngineId,
      homeUrl: organization?.homeUrl ?? currentHomeUrl,
      savedTabGroupsBarDisplay: currentSavedTabGroupsBarDisplay,
      cinematicLightingRenderer: currentCinematicLightingRenderer,
      appearanceSettings: currentAppearanceSettings,
      windows
    }
    writeFileSync(temporaryPath, JSON.stringify(state))
    renameSync(temporaryPath, statePath)
  } catch (error) {
    console.error('No se pudo guardar la organización de pestañas:', error)
    let notified = false
    for (const browserSession of sessions.values()) {
      if (!browserSession.window.isDestroyed()) {
        browserSession.window.webContents.send(
          'browser:persistence-error',
          'No se pudo guardar la organización de pestañas.'
        )
        notified = true
      }
    }
    if (!notified) {
      dialog.showErrorBox(
        'Error al guardar sesiones',
        'No se pudo guardar la organización de pestañas.'
      )
    }
  }
}

function isPersistedSessionCookie(
  value: unknown
): value is Electron.Cookie & { session: true; domain: string } {
  if (typeof value !== 'object' || value === null) return false
  const cookie = value as Partial<Electron.Cookie>
  return (
    cookie.session === true &&
    typeof cookie.domain === 'string' &&
    cookie.domain.length > 0 &&
    typeof cookie.name === 'string' &&
    typeof cookie.value === 'string' &&
    (cookie.path === undefined || typeof cookie.path === 'string') &&
    (cookie.hostOnly === undefined || typeof cookie.hostOnly === 'boolean') &&
    (cookie.secure === undefined || typeof cookie.secure === 'boolean') &&
    (cookie.httpOnly === undefined || typeof cookie.httpOnly === 'boolean') &&
    (cookie.sameSite === 'unspecified' ||
      cookie.sameSite === 'no_restriction' ||
      cookie.sameSite === 'lax' ||
      cookie.sameSite === 'strict')
  )
}

function persistSessionCookies(): Promise<void> {
  const operation = sessionCookieSaveQueue
    .catch(() => undefined)
    .then(async () => {
      const cookies = await session.defaultSession.cookies.get({ session: true })
      const path = sessionCookieStatePath()
      if (cookies.length === 0) {
        if (existsSync(path)) unlinkSync(path)
        await session.defaultSession.cookies.flushStore()
        session.defaultSession.flushStorageData()
        return
      }
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('El almacenamiento cifrado del sistema no está disponible.')
      }

      const storedCookies = cookies.filter(isPersistedSessionCookie)
      if (storedCookies.length !== cookies.length) {
        throw new Error('Algunas cookies de sesión tienen un formato que no se puede conservar.')
      }
      const userDataPath = app.getPath('userData')
      mkdirSync(userDataPath, { recursive: true })
      const temporaryPath = join(userDataPath, `browser-session-cookies-${process.pid}.tmp`)
      writeFileSync(temporaryPath, safeStorage.encryptString(JSON.stringify(storedCookies)), {
        mode: 0o600
      })
      renameSync(temporaryPath, path)
      await session.defaultSession.cookies.flushStore()
      session.defaultSession.flushStorageData()
    })
  sessionCookieSaveQueue = operation
  return operation
}

async function restoreSessionCookies(): Promise<void> {
  const path = sessionCookieStatePath()
  if (!existsSync(path)) return
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('El almacenamiento cifrado del sistema no está disponible.')
  }

  const parsed: unknown = JSON.parse(safeStorage.decryptString(readFileSync(path)))
  if (!Array.isArray(parsed)) {
    throw new Error('El archivo cifrado de cookies de sesión no tiene un formato válido.')
  }
  let failures = parsed.length - parsed.filter(isPersistedSessionCookie).length
  for (const value of parsed) {
    if (!isPersistedSessionCookie(value)) continue
    const domain = value.domain.replace(/^\./, '')
    const cookiePath = value.path?.startsWith('/') ? value.path : '/'
    const details: Electron.CookiesSetDetails = {
      url: `${value.secure ? 'https' : 'http'}://${domain}/`,
      name: value.name,
      value: value.value,
      path: cookiePath,
      secure: value.secure === true,
      httpOnly: value.httpOnly === true,
      sameSite: value.sameSite,
      ...(value.hostOnly ? {} : { domain: value.domain })
    }
    try {
      await session.defaultSession.cookies.set(details)
    } catch (error) {
      failures += 1
      console.error('No se pudo restaurar una cookie de sesión.', error)
    }
  }
  if (failures > 0) {
    throw new Error(`${failures} cookies de sesión no se pudieron restaurar.`)
  }
}

function reportSessionCookiePersistenceError(
  error: unknown,
  operation: 'guardar' | 'recuperar' = 'guardar'
): void {
  const message =
    error instanceof Error
      ? `No se pudieron ${operation} las sesiones de los sitios: ${error.message}`
      : `No se pudieron ${operation} las sesiones de los sitios.`
  console.error(message, error)
  let notified = false
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('browser:persistence-error', message)
      notified = true
    }
  }
  if (!notified) dialog.showErrorBox(`Error al ${operation} sesiones`, message)
}

function scheduleSessionCookiePersistence(): void {
  if (sessionCookieSaveTimer) clearTimeout(sessionCookieSaveTimer)
  sessionCookieSaveTimer = setTimeout(() => {
    sessionCookieSaveTimer = undefined
    void persistSessionCookies().catch(reportSessionCookiePersistenceError)
  }, 300)
}

function getAutofillStoragePath(): string {
  return join(app.getPath('userData'), 'browser-autofill.enc')
}

function readStoredAutofill(): BrowserAutofillEntry[] {
  const path = getAutofillStoragePath()
  if (!existsSync(path)) return []
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('El almacenamiento cifrado del sistema no está disponible.')
  }
  try {
    const parsed: unknown = JSON.parse(safeStorage.decryptString(readFileSync(path)))
    if (!Array.isArray(parsed)) throw new Error('El archivo de autocompletado no es válido.')
    return parsed.filter(
      (entry): entry is BrowserAutofillEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        'name' in entry &&
        typeof entry.name === 'string' &&
        'value' in entry &&
        typeof entry.value === 'string' &&
        'useCount' in entry &&
        typeof entry.useCount === 'number'
    )
  } catch (error) {
    throw new Error(
      `No se pudieron leer los datos de autocompletado cifrados: ${error instanceof Error ? error.message : 'archivo inválido'}`,
      { cause: error }
    )
  }
}

function persistImportedAutofill(imported: BrowserAutofillEntry[]): number {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('El almacenamiento cifrado del sistema no está disponible.')
  }
  const entries = new Map<string, BrowserAutofillEntry>()
  for (const entry of readStoredAutofill()) {
    entries.set(`${entry.name.toLowerCase()}\u0000${entry.value}`, entry)
  }
  let importedCount = 0
  for (const entry of imported) {
    const key = `${entry.name.toLowerCase()}\u0000${entry.value}`
    const previous = entries.get(key)
    if (!previous) importedCount += 1
    if (!previous || entry.useCount > previous.useCount) entries.set(key, entry)
  }

  const userDataPath = app.getPath('userData')
  mkdirSync(userDataPath, { recursive: true })
  const path = getAutofillStoragePath()
  const temporaryPath = join(userDataPath, `browser-autofill-${process.pid}.tmp`)
  writeFileSync(temporaryPath, safeStorage.encryptString(JSON.stringify([...entries.values()])), {
    mode: 0o600
  })
  renameSync(temporaryPath, path)
  return importedCount
}

function readPersistedState(): PersistedBrowserState | undefined {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(join(app.getPath('userData'), 'browser-state.json'), 'utf8')
    )
    if (typeof parsed !== 'object' || parsed === null) return
    const candidate = parsed as Partial<PersistedBrowserState>
    const normalizeWindow = (value: unknown): PersistedWindowState | undefined => {
      if (typeof value !== 'object' || value === null) return
      const storedWindow = value as Partial<PersistedWindowState>
      if (!Array.isArray(storedWindow.tabs)) return
      const storedGroups = Array.isArray(storedWindow.groups) ? storedWindow.groups : []
      const groups = storedGroups.filter(
        (group): group is TabGroup =>
          typeof group === 'object' &&
          group !== null &&
          typeof group.id === 'string' &&
          typeof group.title === 'string' &&
          group.title.length > 0 &&
          groupColors.includes(group.color) &&
          typeof group.collapsed === 'boolean'
      )
      const savedGroups = (Array.isArray(storedWindow.savedGroups)
        ? storedWindow.savedGroups
        : []
      ).filter(
        (group): group is SavedTabGroup =>
          typeof group === 'object' &&
          group !== null &&
          typeof group.id === 'string' &&
          typeof group.title === 'string' &&
          group.title.length > 0 &&
          groupColors.includes(group.color) &&
          typeof group.collapsed === 'boolean' &&
          typeof group.sortOrder === 'number' &&
          Number.isInteger(group.sortOrder) &&
          Array.isArray(group.tabs) &&
          group.tabs.length > 0 &&
          group.tabs.every(
            (tab) =>
              typeof tab === 'object' &&
              tab !== null &&
              typeof tab.id === 'string' &&
              typeof tab.url === 'string' &&
              typeof tab.title === 'string' &&
              typeof tab.sortOrder === 'number' &&
              Number.isInteger(tab.sortOrder)
          )
      )
      const groupIds = new Set(groups.map((group) => group.id))
      const tabs = storedWindow.tabs.filter(
        (tab): tab is BrowserTab =>
          typeof tab === 'object' &&
          tab !== null &&
          typeof tab.id === 'string' &&
          typeof tab.title === 'string' &&
          typeof tab.url === 'string' &&
          typeof tab.favicon === 'string' &&
          (tab.groupId === undefined || typeof tab.groupId === 'string')
      )
      if (!tabs.length && !savedGroups.length) return
      const activeGroupIds = new Set(tabs.map((tab) => tab.groupId).filter(Boolean))
      return {
        id:
          typeof storedWindow.id === 'string' && uuidPattern.test(storedWindow.id)
            ? storedWindow.id
            : randomUUID(),
        workspaceContextId:
          typeof storedWindow.workspaceContextId === 'string' &&
          uuidPattern.test(storedWindow.workspaceContextId)
            ? storedWindow.workspaceContextId
            : randomUUID(),
        workspaceId:
          typeof storedWindow.workspaceId === 'string' &&
          uuidPattern.test(storedWindow.workspaceId)
            ? storedWindow.workspaceId
            : null,
        tabs: tabs.map((tab) => ({
          ...tab,
          faviconCandidates: resolveFaviconCandidates(
            Array.isArray(tab.faviconCandidates)
              ? tab.faviconCandidates.filter(
                  (favicon): favicon is string => typeof favicon === 'string'
                )
              : tab.favicon
                ? [tab.favicon]
                : [],
            tab.url
          ),
          groupId: groupIds.has(tab.groupId ?? '') ? tab.groupId : undefined,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          audioPlaying: false,
          audioMuted: tab.audioMuted === true
        })),
        groups: groups
          .filter((group) => activeGroupIds.has(group.id))
          .map((group) => ({
            ...group,
            savedGroupId:
              typeof group.savedGroupId === 'string' && uuidPattern.test(group.savedGroupId)
                ? group.savedGroupId
                : undefined,
            tabIds: []
          })),
        savedGroups,
        activeTabId:
          typeof storedWindow.activeTabId === 'string' &&
          tabs.some((tab) => tab.id === storedWindow.activeTabId)
            ? storedWindow.activeTabId
            : tabs[0]?.id ?? ''
      }
    }
    const storedWindows =
      Array.isArray(candidate.windows) && candidate.windows.length > 0
        ? candidate.windows
        : [candidate]
    const windows = storedWindows
      .map((windowState) => normalizeWindow(windowState))
      .filter((windowState): windowState is PersistedWindowState => windowState !== undefined)
    if (windows.length === 0) return
    const primaryWindow = windows[0]
    const storedSearchEngines = Array.isArray(candidate.searchEngines)
      ? candidate.searchEngines.filter(
          (engine): engine is BrowserSearchEngine =>
            typeof engine === 'object' &&
            engine !== null &&
            typeof engine.id === 'string' &&
            typeof engine.name === 'string' &&
            typeof engine.keyword === 'string' &&
            typeof engine.searchUrl === 'string' &&
            isHttpUrl(
              engine.searchUrl.replace('{searchTerms}', 'search').replace('%s', 'search')
            ) &&
            typeof engine.isDefault === 'boolean'
        )
      : []
    const mergedSearchEngines = mergeSearchEngines(storedSearchEngines)
    const defaultSearchEngineId =
      typeof candidate.defaultSearchEngineId === 'string' &&
      storedSearchEngines.some((engine) => engine.id === candidate.defaultSearchEngineId)
        ? resolveSearchEngineId(storedSearchEngines, candidate.defaultSearchEngineId)
        : DEFAULT_SEARCH_ENGINE_ID
    const searchEngines = mergedSearchEngines.map((engine) => ({
      ...engine,
      isDefault: engine.id === defaultSearchEngineId
    }))
    return {
      ...primaryWindow,
      savedTabGroupsBarDisplay:
        candidate.savedTabGroupsBarDisplay === 'all' ? 'all' : 'home',
      cinematicLightingRenderer:
        candidate.cinematicLightingRenderer === 'canvas' ? 'canvas' : 'css',
      autoplayMode: isAutoplayMode(candidate.autoplayMode)
        ? candidate.autoplayMode
        : defaultAutoplayMode,
      adBlockSettings: isAdBlockSettings(candidate.adBlockSettings)
        ? candidate.adBlockSettings
        : { ...defaultAdBlockSettings },
      searchEngines,
      defaultSearchEngineId,
      homeUrl:
        typeof candidate.homeUrl === 'string' && isHttpUrl(candidate.homeUrl)
          ? candidate.homeUrl
          : '',
      windows
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('No se pudo leer la organización guardada de pestañas:', error)
      dialog.showErrorBox(
        'No se pudieron recuperar las sesiones',
        'No se pudo leer el archivo de sesiones guardadas. Se abrirá una ventana nueva.'
      )
    }
    return
  }
}

function sendGroupsUpdated(session: WindowSession): void {
  if (!session.window.isDestroyed()) {
    session.window.webContents.send('browser:tab-groups-updated', getOrganization(session).groups)
  }
}

function sendOrganizationUpdated(session: WindowSession): void {
  if (!session.window.isDestroyed()) {
    session.window.webContents.send('browser:organization-updated', getOrganization(session))
  }
}

function toggleDevTools(contents: WebContents): void {
  if (contents.isDevToolsOpened()) contents.closeDevTools()
  else contents.openDevTools({ mode: 'detach' })
}

function attachBrowserShortcuts(contents: WebContents, getSession: () => WindowSession): void {
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const owner = getSession()

    const plainShortcut =
      !input.control && !input.meta && !input.alt && !input.shift && !input.isAutoRepeat
    if (input.key === 'F11' && plainShortcut) {
      event.preventDefault()
      toggleBrowserFullscreen(owner)
      return
    }
    if (
      input.key === 'Escape' &&
      owner.window.isFullScreen() &&
      owner.playerFullscreenTabId === null
    ) {
      event.preventDefault()
      setBrowserFullscreen(owner, false)
      return
    }

    const key = input.key.toLowerCase()
    const commandOrControl = input.control || input.meta
    const toggleInspector = input.key === 'F12' || (commandOrControl && input.shift && key === 'i')
    const reloadActiveTab = (commandOrControl && key === 'r') || input.key === 'F5'

    if (toggleInspector) {
      event.preventDefault()
      const activeTab = owner.tabs.get(owner.activeTabId)
      if (activeTab?.view) toggleDevTools(activeTab.view.webContents)
    } else if (reloadActiveTab) {
      event.preventDefault()
      const activeTab = owner.tabs.get(owner.activeTabId)
      if (activeTab) {
        markManualPageReload(activeTab)
        activeTab.view?.webContents.reload()
      }
    }
  })
}

function setBrowserFullscreen(session: WindowSession, fullscreen: boolean): void {
  if (session.window.isDestroyed() || session.window.isFullScreen() === fullscreen) return
  session.window.setFullScreen(fullscreen)
}

function toggleBrowserFullscreen(session: WindowSession): void {
  if (!session.window.isDestroyed()) {
    setBrowserFullscreen(session, !session.window.isFullScreen())
  }
}

function sendPlayerFullscreenState(session: WindowSession, fullscreen: boolean): void {
  if (!session.window.isDestroyed()) {
    session.window.webContents.send('window:player-fullscreen-changed', fullscreen)
  }
}

function updatePlayerFullscreenState(
  session: WindowSession,
  tabId: string,
  fullscreen: boolean
): void {
  if (session.window.isDestroyed() || session.activeTabId !== tabId) return
  if (fullscreen) {
    if (session.playerFullscreenTabId === tabId) return
    session.playerFullscreenTabId = tabId
    sendPlayerFullscreenState(session, true)
  } else if (session.playerFullscreenTabId === tabId) {
    session.playerFullscreenTabId = null
    sendPlayerFullscreenState(session, false)
  }
}

function leavePlayerFullscreen(session: WindowSession, exitPage = true): void {
  const tabId = session.playerFullscreenTabId
  if (!tabId) return
  session.playerFullscreenTabId = null
  sendPlayerFullscreenState(session, false)
  if (!exitPage || session.window.isDestroyed()) return

  const contents = session.tabs.get(tabId)?.view?.webContents
  if (!contents || contents.isDestroyed()) return
  void contents
    .executeJavaScript('if (document.fullscreenElement) document.exitFullscreen()')
    .catch((error: unknown) => {
      console.error('No se pudo salir de la pantalla completa del reproductor:', error)
    })
}

function setActiveTab(session: WindowSession, tabId: string, recordActivation = true): void {
  const changed = session.activeTabId !== tabId
  const previousTabId = session.activeTabId || null
  if (session.activeTabId !== tabId) leavePlayerFullscreen(session)
  session.activeTabId = tabId
  if (changed && recordActivation) {
    const tab = session.tabs.get(tabId)
    if (tab) {
      recordHistoryActivity(session, 'tab_activated', tab, {
        url: tab.state.url,
        title: tab.state.title,
        previousTabId
      })
    }
  }
  if (changed) void synchronizeTabGroups(session)
}

function attachPlayerFullscreen(
  contents: WebContents,
  getSession: () => WindowSession,
  tabId: string
): void {
  contents.on('enter-html-full-screen', () => {
    updatePlayerFullscreenState(getSession(), tabId, true)
  })
  contents.on('leave-html-full-screen', () => {
    updatePlayerFullscreenState(getSession(), tabId, false)
  })
}

function getSession(senderId: number): WindowSession {
  let session = sessions.get(senderId)
  if (!session) {
    const senderWindow = BrowserWindow.getAllWindows().find(
      (window) => window.webContents.id === senderId
    )
    const parentWindow = senderWindow?.getParentWindow()
    if (parentWindow) session = sessions.get(parentWindow.webContents.id)
  }
  if (!session || session.window.isDestroyed())
    throw new Error('La ventana del navegador ya no está disponible.')
  return session
}

function withMainStack(cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause)
  const stack = cause instanceof Error ? cause.stack : undefined
  return new Error(`${message}\n\n[ORIGEN PRINCIPAL]\n${stack ?? '(sin stack)'}`)
}

function getExtensionManager(): ExtensionManager {
  if (!extensionManager) throw new Error('El gestor de extensiones aún no está listo.')
  return extensionManager
}

function getExtensionPopupManager(): ExtensionPopupManager {
  if (!extensionPopupManager) throw new Error('El gestor de popups aún no está listo.')
  return extensionPopupManager
}

function getAutoUpdaterService(): AutoUpdaterService {
  if (!autoUpdaterService) throw new Error('El actualizador aún no está listo.')
  return autoUpdaterService
}

function broadcastExtensionState(): void {
  const state = getExtensionManager().getState()
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('extensions:updated', state)
    }
  }
}

function sendTabState(session: WindowSession, tab: TabRecord): void {
  if (!session.window.isDestroyed())
    session.window.webContents.send('browser:tab-updated', tab.state)
}

function updateTab(
  session: WindowSession,
  tab: TabRecord,
  patch: Partial<BrowserTab>,
  persist = true
): void {
  if (session.tabs.get(tab.state.id) !== tab) return
  tab.state = { ...tab.state, ...patch }
  sendTabState(session, tab)
  if (persist) persistSession(session)
}

function clearCinematicLighting(session: WindowSession, tab: TabRecord): void {
  if (!tab.cinematicLightingState) return
  tab.cinematicLightingState = undefined
  if (!session.window.isDestroyed()) {
    session.window.webContents.send('browser:cinematic-lighting-updated', tab.state.id, null)
  }
}

function handleCinematicLightingMessage(event: Electron.IpcMainEvent, payload: unknown): void {
  const owner = viewOwners.get(event.sender.id)
  const frame = event.senderFrame
  if (!owner || !frame || frame !== event.sender.mainFrame) return

  const tab = [...owner.tabs.values()].find((candidate) => candidate.view?.webContents === event.sender)
  if (!tab) return
  if (!isCinematicLightingUrl(frame.url)) {
    console.warn('Se rechazó iluminación cinematográfica desde un origen no autorizado.')
    return
  }
  if (payload === null) {
    clearCinematicLighting(owner, tab)
    return
  }
  if (!isCinematicLightingState(payload)) {
    console.warn('Se rechazó un estado de iluminación cinematográfica no válido.')
    return
  }
  if (!payload.enabled) {
    clearCinematicLighting(owner, tab)
    return
  }

  tab.cinematicLightingState = payload
  if (!owner.window.isDestroyed()) {
    owner.window.webContents.send('browser:cinematic-lighting-updated', tab.state.id, payload)
  }
}

function updateTabAudioState(
  session: WindowSession,
  tab: TabRecord,
  patch: Partial<Pick<BrowserTab, 'audioPlaying' | 'audioMuted'>>,
  persist = false
): void {
  if (session.tabs.get(tab.state.id) !== tab) return
  tab.state = { ...tab.state, ...patch }
  if (!session.window.isDestroyed()) {
    session.window.webContents.send('browser:tab-audio-updated', {
      tabId: tab.state.id,
      audioPlaying: tab.state.audioPlaying,
      audioMuted: tab.state.audioMuted
    })
  }
  if (persist) persistSession(session)
}

function broadcastHistoryUpdated(): void {
  for (const browserSession of sessions.values()) {
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (contents && !contents.isDestroyed() && isHistoryUrl(contents.getURL())) {
        contents.send('history:updated')
      }
    }
  }
}

function broadcastHomeBookmarks(browserSession: WindowSession): void {
  for (const tab of browserSession.tabs.values()) {
    const contents = tab.view?.webContents
    if (contents && !contents.isDestroyed() && isHomeUrl(contents.getURL())) {
      contents.send('home:bookmarks-updated', browserSession.homeBookmarks)
    }
  }
}

function broadcastSavedTabGroupsUpdated(): void {
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('browser:saved-tab-groups-updated')
    }
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (contents && !contents.isDestroyed() && isHomeUrl(contents.getURL())) {
        contents.send('home:saved-tab-groups-updated')
      }
    }
  }
}

function broadcastHomeBackground(background: BrowserHomeBackground): void {
  currentHomeBackground = background
  for (const browserSession of sessions.values()) {
    browserSession.homeBackground = background
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('home:background-updated', background)
    }
  }
}

function recordLocalHistoryVisit(tab: TabRecord, url: string, notifyRenderer = true): boolean {
  if (browserHistoryQuitting) return false
  const contents = tab.view?.webContents
  if (!contents || !isHttpUrl(url)) {
    tab.historyVisitId = undefined
    tab.historyEntryIndex = undefined
    tab.historyVisitUrl = undefined
    return false
  }
  const normalizedUrl = normalizeNavigationUrl(url)
  const entryIndex = contents.navigationHistory.getActiveIndex()
  if (
    normalizedUrl &&
    tab.historyVisitId &&
    tab.historyEntryIndex === entryIndex &&
    tab.historyVisitUrl === normalizedUrl
  ) {
    return false
  }
  const owner = [...sessions.values()].find((item) => item.tabs.get(tab.state.id) === tab)
  const id = getBrowserHistoryStore().addVisit({
    url,
    title: contents.getTitle() || url,
    faviconUrl: contents.getURL() === url ? tab.state.faviconCandidates?.[0] : undefined,
    tabId: tab.state.id,
    sessionId: owner?.historySessionId
  })
  tab.historyVisitId = id
  tab.historyEntryIndex = entryIndex
  tab.historyVisitUrl = id ? normalizedUrl : undefined
  if (!id) return false
  if (notifyRenderer) broadcastHistoryUpdated()
  return true
}

function recordHistoryVisit(
  tab: TabRecord,
  url: string,
  navigationSource: 'manual' | 'automatic' = 'manual'
): void {
  if (
    browserHistoryQuitting ||
    tab.restoringTimelineNavigation ||
    tab.restoringTimelineUrl !== undefined
  ) {
    return
  }
  const recorded = recordLocalHistoryVisit(tab, url)
  if (!recorded && !tab.historyVisitId) return
  const contents = tab.view?.webContents
  const owner = [...sessions.values()].find((item) => item.tabs.get(tab.state.id) === tab)
  if (contents && owner) {
    recordHistoryActivity(owner, 'navigation', tab, {
      url,
      title: contents.getTitle() || url,
      navigationSource
    })
  }
}

function synchronizeHistoryEvent(event: BrowserActivityEvent): Promise<void> {
  if (browserHistoryClearTask) {
    return browserHistoryClearTask.catch(() => undefined).then(() => synchronizeHistoryEvent(event))
  }
  const store = browserHistoryStore
  const authService = electronAuthService
  if (!store || !authService) {
    return Promise.reject(
      new Error('No se pudo conectar con el servidor para guardar la actividad.')
    )
  }
  try {
    if (!authService.getUser()) {
      return Promise.reject(new Error('Inicia sesión para guardar la línea de tiempo en el servidor.'))
    }
  } catch (error) {
    return Promise.reject(error)
  }

  const previousTask = browserHistorySyncTask ?? Promise.resolve()
  const syncTask = previousTask
    .catch(() => undefined)
    .then(async () => {
      if (!event.windowId) {
        throw new Error('El evento de actividad no tiene una ventana asociada.')
      }
      const installationId = store.getInstallationId()
      const ownerSession = event.tabId
        ? [...sessions.values()].find((session) =>
            [...session.tabs.values()].some((tab) => tab.state.id === event.tabId)
          )
        : undefined
      const tabRecord = ownerSession && event.tabId ? ownerSession.tabs.get(event.tabId) : undefined
      const tabSortOrder =
        ownerSession && tabRecord ? [...ownerSession.tabs.keys()].indexOf(tabRecord.state.id) : null
      const syncEvent: BrowserHistorySyncEvent = {
        device: getHistoryDeviceInfo(installationId),
        sessionId: event.sessionId,
        windowId: event.windowId,
        tabId: event.tabId,
        previousTabId: event.previousTabId ?? null,
        tabSortOrder,
        tabTitle: tabRecord?.state.title ?? event.title ?? null,
        eventId: event.id,
        eventType: event.type,
        interactionType: event.interactionType,
        targetType: event.targetType,
        pageUrl: event.url,
        pageTitle: event.title,
        destinationUrl: event.destinationUrl,
        navigationSource: event.navigationSource,
        occurredAt: new Date(event.occurredAt).toISOString(),
        utcOffsetMinutes: -new Date(event.occurredAt).getTimezoneOffset()
      }
      const synced = await authService.recordHistoryEvent(syncEvent)
      if (!synced) {
        throw new Error('Inicia sesión para guardar la línea de tiempo en el servidor.')
      }
      if (
        event.type === 'navigation' &&
        browserHistoryNavigationSync?.eventId === event.id
      ) {
        browserHistoryNavigationSync = {
          eventId: event.id,
          state: 'saved',
          occurredAt: event.occurredAt,
          url: event.url ?? undefined
        }
      }
      browserHistorySyncError = undefined
      broadcastHistoryUpdated()
    })
  const trackedTask = syncTask.finally(() => {
    if (browserHistorySyncTask === trackedTask) browserHistorySyncTask = undefined
  })
  browserHistorySyncTask = trackedTask
  return trackedTask
}

async function clearRemoteHistory(store: BrowserHistoryStore): Promise<void> {
  if (browserHistoryClearTask) return browserHistoryClearTask
  const authService = electronAuthService
  if (!authService) throw new Error('No se pudo conectar con el servidor para borrar el historial.')

  const clearTask = (async () => {
    if (browserHistorySyncTask) await browserHistorySyncTask
    const cleared = await authService.clearHistoryTimeline(store.getInstallationId())
    if (!cleared) {
      throw new Error(
        'Inicia sesión para borrar también la línea de tiempo guardada en el servidor.'
      )
    }
    store.clear()
    browserHistorySyncError = undefined
    browserHistoryNavigationSync = { state: 'not_detected' }
    broadcastHistoryUpdated()
  })()
  browserHistoryClearTask = clearTask
  try {
    await clearTask
  } finally {
    if (browserHistoryClearTask === clearTask) browserHistoryClearTask = undefined
  }
}

function getHistoryDeviceInfo(installationId: string): BrowserHistoryDeviceInfo {
  const platform =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux'
  const machineName = hostname().trim()
  return {
    installationId,
    deviceName: (machineName ? `${machineName} (${platform})` : `JBrowser (${platform})`).slice(
      0,
      120
    ),
    platform,
    osVersion: process.getSystemVersion(),
    appVersion: app.getVersion(),
    locale: app.getLocale(),
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  }
}

function isBrowserActivityType(value: string): value is BrowserActivityType {
  return [
    'session_started',
    'session_ended',
    'window_focused',
    'window_blurred',
    'tab_opened',
    'tab_activated',
    'tab_closed',
    'tab_reordered',
    'navigation',
    'page_reloaded',
    'page_interaction',
    'download_started',
    'download_completed'
  ].includes(value)
}

function isBrowserInteractionType(
  value: string | null
): value is NonNullable<BrowserActivityEvent['interactionType']> {
  return (
    value === 'link_click' ||
    value === 'button_click' ||
    value === 'media_play' ||
    value === 'media_pause' ||
    value === 'scroll' ||
    value === 'form_submit' ||
    value === 'download' ||
    value === 'other'
  )
}

function isBrowserTargetType(
  value: string | null
): value is NonNullable<BrowserActivityEvent['targetType']> {
  return (
    value === 'link' ||
    value === 'button' ||
    value === 'media' ||
    value === 'form' ||
    value === 'page' ||
    value === 'other'
  )
}

function installPageInteractionTracking(contents: WebContents): void {
  const script = `(() => {
    const handler = window.__jBrowserHistoryTrackingHandler
    if (handler) document.removeEventListener('click', handler, true)
    delete window.__jBrowserHistoryTrackingHandler
  })()`
  void contents.executeJavaScript(script).catch((error: unknown) => {
    console.error('No se pudo desactivar el registro de interacciones:', error)
  })
}

function recordHistoryActivity(
  browserSession: WindowSession,
  type: BrowserActivityType,
  tab?: TabRecord,
  details: {
    interactionType?:
      | 'link_click'
      | 'button_click'
      | 'media_play'
      | 'media_pause'
      | 'scroll'
      | 'form_submit'
      | 'other'
    targetType?: 'link' | 'button' | 'media' | 'form' | 'page' | 'other'
    url?: string
    title?: string
    destinationUrl?: string
    navigationSource?: 'manual' | 'automatic'
    previousTabId?: string | null
  } = {},
  allowDuringQuitting = false
): void {
  if (!browserHistoryStore || (browserHistoryQuitting && !allowDuringQuitting)) return
  try {
    if (type === 'navigation' && tab) {
      const normalizedUrl = normalizeNavigationUrl(details.url ?? '')
      if (!normalizedUrl || normalizedUrl === tab.lastTimelineNavigationUrl) return
      tab.lastTimelineNavigationUrl = normalizedUrl
    }
    const activity = browserHistoryStore.recordActivity({
      sessionId: browserSession.historySessionId,
      windowId: browserSession.historyWindowId,
      tabId: tab?.state.id ?? null,
      type,
      ...(details.url && isHttpUrl(details.url) ? { url: details.url } : {}),
      ...(details.title ? { title: details.title } : {}),
      ...(details.destinationUrl && isHttpUrl(details.destinationUrl)
        ? { destinationUrl: details.destinationUrl }
        : {}),
      navigationSource: details.navigationSource ?? null,
      previousTabId: details.previousTabId ?? null,
      ...(details.interactionType ? { interactionType: details.interactionType } : {}),
      ...(details.targetType ? { targetType: details.targetType } : {}),
      ...(type === 'page_interaction' ? {} : { interactionType: null, targetType: null })
    })
    if (type === 'navigation') {
      browserHistoryNavigationSync = {
        eventId: activity.id,
        state: 'pending',
        occurredAt: activity.occurredAt,
        url: activity.url ?? undefined
      }
    }
    void synchronizeHistoryEvent(activity).catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message : 'No se pudo sincronizar un evento del historial.'
      browserHistorySyncError =
        message
      if (
        type === 'navigation' &&
        browserHistoryNavigationSync?.eventId === activity.id
      ) {
        browserHistoryNavigationSync = {
          eventId: activity.id,
          state: 'error',
          occurredAt: activity.occurredAt,
          url: activity.url ?? undefined,
          message
        }
      }
      console.error('No se pudo sincronizar el historial:', error)
      broadcastHistoryUpdated()
    })
    if (type === 'navigation') void synchronizeTabGroups(browserSession)
    broadcastHistoryUpdated()
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'No se pudo registrar la actividad del historial.'
    if (type === 'navigation') {
      browserHistorySyncError = message
      browserHistoryNavigationSync = {
        eventId: randomUUID(),
        state: 'error',
        occurredAt: Date.now(),
        url: details.url,
        message
      }
      broadcastHistoryUpdated()
    }
    console.error('No se pudo registrar la actividad del historial:', error)
  }
}

function synchronizeTabGroups(browserSession: WindowSession): Promise<void> {
  const store = browserHistoryStore
  const authService = electronAuthService
  if (!store || !authService) return Promise.resolve()
  try {
    if (!authService.getUser()) return Promise.resolve()
  } catch (error) {
    browserHistorySyncError =
      error instanceof Error ? error.message : 'No se pudo leer la sesión para sincronizar grupos.'
    console.error('No se pudo leer la sesión para sincronizar grupos de pestañas:', error)
    broadcastHistoryUpdated()
    return Promise.reject(error)
  }

  const previousTask = browserTabGroupsSyncTask ?? Promise.resolve()
  const syncTask = previousTask
    .catch(() => undefined)
    .then(async () => {
      if (browserHistoryDeviceRegistrationTask) {
        await browserHistoryDeviceRegistrationTask.catch(() => undefined)
      }
      if (browserHistorySyncTask) await browserHistorySyncTask.catch(() => undefined)
      if (!authService.getUser()) return

      const snapshot: BrowserTabGroupsSyncRequest = {
        installationId: store.getInstallationId(),
        sessionId: browserSession.historySessionId,
        windowId: browserSession.historyWindowId,
        workspaceWindowId: browserSession.restoreId,
        workspaceId: browserSession.workspaceId,
        groups: [
          ...browserSession.groups.map((group, sortOrder) => ({
            id: group.id,
            title: group.title,
            color: group.color,
            sortOrder,
            collapsed: group.collapsed,
            saved: false
          })),
          ...browserSession.savedGroups.map((group) => ({
            id: group.id,
            title: group.title,
            color: group.color,
            sortOrder: browserSession.groups.length + group.sortOrder,
            collapsed: group.collapsed,
            saved: true
          }))
        ],
        tabs: [
          ...[...browserSession.tabs.values()].map((tab, sortOrder) => {
            const contents = tab.view?.webContents
            return {
              id: tab.state.id,
              groupId: tab.state.groupId ?? null,
              url:
                contents && !contents.isDestroyed()
                  ? contents.getURL() || tab.state.url
                  : tab.state.url,
              title:
                contents && !contents.isDestroyed()
                  ? contents.getTitle() || tab.state.title
                  : tab.state.title,
              sortOrder,
              active: tab.state.id === browserSession.activeTabId,
              closed: false
            }
          }),
          ...browserSession.savedGroups.flatMap((group) =>
            group.tabs.map((tab) => ({
              id: tab.id,
              groupId: group.id,
              url: tab.url,
              title: tab.title,
              sortOrder: tab.sortOrder,
              active: false,
              closed: true
            }))
          )
        ]
      }
      const synced = await authService.syncTabGroups(snapshot)
      if (!synced) throw new Error('No se pudieron guardar los grupos de pestañas en el servidor.')
      browserHistorySyncError = undefined
      broadcastHistoryUpdated()
    })
  const trackedTask = syncTask.finally(() => {
    if (browserTabGroupsSyncTask === trackedTask) browserTabGroupsSyncTask = undefined
  })
  browserTabGroupsSyncTask = trackedTask
  void trackedTask.catch((error: unknown) => {
    browserHistorySyncError =
      error instanceof Error ? error.message : 'No se pudieron sincronizar los grupos de pestañas.'
    console.error('No se pudieron sincronizar los grupos de pestañas:', error)
    broadcastHistoryUpdated()
  })
  return trackedTask
}

function addTab(
  session: WindowSession,
  loadHomePage = true,
  initialState?: Pick<BrowserTab, 'id' | 'title' | 'url' | 'groupId'>
): BrowserTab {
  const tab: TabRecord = {
    state: {
      id: initialState?.id ?? randomUUID(),
      title: initialState?.title ?? 'Nueva pestaña',
      url: initialState?.url ?? HOME_URL,
      favicon: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      audioPlaying: false,
      audioMuted: false,
      ...(initialState?.groupId ? { groupId: initialState.groupId } : {})
    }
  }
  session.tabs.set(tab.state.id, tab)
  recordHistoryActivity(session, 'tab_opened', tab, {
    url: tab.state.url,
    title: tab.state.title
  })
  setActiveTab(session, tab.state.id, false)
  for (const item of session.tabs.values()) item.view?.setVisible(false)
  if (loadHomePage) {
    const view = createView(session, tab)
    refreshPersistentYoutubePlayback(session, HOME_URL)
    broadcastHomeTabPlaybackActivity(session, HOME_URL)
    void view.webContents.loadURL(HOME_URL).catch((error: unknown) => {
      console.error('No se pudo cargar la página principal:', error)
      updateTab(session, tab, { loading: false })
    })
  }
  session.window.webContents.send('browser:tab-created', tab.state)
  persistSession(session)
  return tab.state
}

function moveTabRecord(
  session: WindowSession,
  tabId: string,
  groupId: string | null,
  beforeTabId?: string
): BrowserOrganization {
  const record = session.tabs.get(tabId)
  if (!record) throw new Error('La pestaña ya no existe.')
  if (groupId && !session.groups.some((group) => group.id === groupId)) {
    throw new Error('El grupo de pestañas ya no existe.')
  }

  const currentOrder = [...session.tabs.values()]
  const previousGroupId = record.state.groupId
  record.state = { ...record.state, groupId: groupId ?? undefined }
  const ordered = currentOrder.filter((item) => item !== record)
  const explicitIndex = beforeTabId
    ? ordered.findIndex((item) => item.state.id === beforeTabId)
    : -1
  let insertionIndex = explicitIndex
  if (insertionIndex < 0 && groupId) {
    const lastGroupIndex = ordered.reduce(
      (last, item, index) => (item.state.groupId === groupId ? index : last),
      -1
    )
    insertionIndex = lastGroupIndex >= 0 ? lastGroupIndex + 1 : ordered.length
  }
  if (insertionIndex < 0) insertionIndex = ordered.length
  ordered.splice(insertionIndex, 0, record)
  if (
    previousGroupId === (groupId ?? undefined) &&
    ordered.every((item, index) => item === currentOrder[index])
  ) {
    return getOrganization(session)
  }
  session.tabs = new Map(ordered.map((item) => [item.state.id, item]))
  recordHistoryActivity(session, 'tab_reordered', record, {
    url: record.state.url,
    title: record.state.title
  })
  session.groups = session.groups.filter(
    (group) =>
      group.id === groupId ||
      [...session.tabs.values()].some((item) => item.state.groupId === group.id)
  )

  const tab = session.tabs.get(tabId)
  if (tab) sendTabState(session, tab)
  sendGroupsUpdated(session)
  persistSession(session)
  void synchronizeTabGroups(session)
  return getOrganization(session)
}

function reorderTabGroupRecord(
  session: WindowSession,
  groupId: string,
  beforeTabId?: string
): BrowserOrganization {
  if (!session.groups.some((group) => group.id === groupId)) {
    throw new Error('El grupo de pestañas ya no existe.')
  }
  const currentOrder = [...session.tabs.values()]
  const movingTabs = currentOrder.filter((tab) => tab.state.groupId === groupId)
  if (movingTabs.length === 0) {
    throw new Error('El grupo no contiene pestañas para mover.')
  }
  const remainingTabs = currentOrder.filter((tab) => tab.state.groupId !== groupId)
  const insertionIndex =
    beforeTabId === undefined
      ? remainingTabs.length
      : remainingTabs.findIndex((tab) => tab.state.id === beforeTabId)
  if (insertionIndex < 0) {
    throw new Error('La pestaña de destino ya no existe.')
  }
  const reorderedTabs = [
    ...remainingTabs.slice(0, insertionIndex),
    ...movingTabs,
    ...remainingTabs.slice(insertionIndex)
  ]
  if (reorderedTabs.every((tab, index) => tab === currentOrder[index])) {
    return getOrganization(session)
  }

  session.tabs = new Map(reorderedTabs.map((tab) => [tab.state.id, tab]))
  const groupPositions = new Map<string, number>()
  reorderedTabs.forEach((tab, index) => {
    if (tab.state.groupId && !groupPositions.has(tab.state.groupId)) {
      groupPositions.set(tab.state.groupId, index)
    }
  })
  session.groups = [...session.groups].sort(
    (left, right) =>
      (groupPositions.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
      (groupPositions.get(right.id) ?? Number.MAX_SAFE_INTEGER)
  )
  sendGroupsUpdated(session)
  persistSession(session)
  void synchronizeTabGroups(session)
  return getOrganization(session)
}

async function closeTabRecord(
  session: WindowSession,
  tabId: string,
  synchronize = true
): Promise<void> {
  const tab = session.tabs.get(tabId)
  if (!tab) return
  recordHistoryActivity(session, 'tab_closed', tab, {
    url: tab.state.url,
    title: tab.state.title
  })
  if (session.playerFullscreenTabId === tabId) leavePlayerFullscreen(session, false)
  if (tab.view) {
    session.window.contentView.removeChildView(tab.view)
    if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close()
  }
  session.tabs.delete(tabId)
  session.wallpaperPlaybackByTab.delete(tabId)
  if (session.lastHomeTabId === tabId) session.lastHomeTabId = undefined
  session.groups = session.groups.filter((group) =>
    [...session.tabs.values()].some((item) => item.state.groupId === group.id)
  )
  if (synchronize) void synchronizeTabGroups(session)
}

function resolveAddress(input: string, browserSession?: WindowSession): string {
  const value = input.trim()
  if (!value) throw new Error('Escribe una dirección o una búsqueda.')

  const explicitProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(value)
  const looksLikeHost =
    /^(localhost|(?:[\w-]+\.)+[a-z]{2,}|(?:\d{1,3}\.){3}\d{1,3})(:\d+)?(?:[/?#]|$)/i.test(value)

  if (explicitProtocol || looksLikeHost) {
    const candidate = explicitProtocol ? value : `https://${value}`
    let url: URL
    try {
      url = new URL(candidate)
    } catch {
      throw new Error('La dirección no es válida.')
    }
    if (isHistoryUrl(url.href)) return 'navegador://history'
    if (isHomeUrl(url.href)) return HOME_URL
    if (isSettingsUrl(url.href)) return SETTINGS_URL
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('Solo se permiten direcciones web HTTP y HTTPS.')
    }
    return url.toString()
  }

  const engine =
    browserSession?.searchEngines.find(
      (item) => item.id === browserSession.defaultSearchEngineId
    ) ?? BUILTIN_SEARCH_ENGINES.find((item) => item.id === DEFAULT_SEARCH_ENGINE_ID)
  const searchUrl = engine ? buildSearchUrl(engine.searchUrl, value) : ''
  if (isHttpUrl(searchUrl)) return searchUrl
  const google = BUILTIN_SEARCH_ENGINES.find((item) => item.id === DEFAULT_SEARCH_ENGINE_ID)
  if (!google) throw new Error('No se encontró el proveedor de búsqueda predeterminado.')
  return buildSearchUrl(google.searchUrl, value)
}

function isHistoryUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'navegador:' &&
      url.hostname === 'history' &&
      (url.pathname === '' || url.pathname === '/') &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

function isHomeUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'navegador:' &&
      url.hostname === 'home' &&
      (url.pathname === '' || url.pathname === '/') &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

function isSettingsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'navegador:' &&
      url.hostname === 'settings' &&
      (url.pathname === '' || url.pathname === '/') &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
}

function isPersistentYoutubePlayerUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'navegador:' &&
      url.hostname === 'home' &&
      (url.pathname === '' || url.pathname === '/') &&
      url.search === '?persistent-wallpaper-player=1' &&
      !url.hash
    )
  } catch {
    return false
  }
}

function getTabUrl(tab: TabRecord): string {
  const contents = tab.view?.webContents
  if (contents && !contents.isDestroyed()) {
    if (contents.getURL() === tab.errorPageUrl && tab.failedNavigationUrl) {
      return tab.failedNavigationUrl
    }
    const url = contents.getURL()
    if (url) return url
  }
  return tab.state.url
}

function getYouTubeVideoId(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const parts = url.pathname.split('/').filter(Boolean)
    let id = ''
    if (host === 'youtu.be') id = parts[0] ?? ''
    else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (url.pathname === '/watch') id = url.searchParams.get('v') ?? ''
      else if (['shorts', 'embed', 'live'].includes(parts[0] ?? '')) id = parts[1] ?? ''
    }
    return /^[\w-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

function getHomePlaybackOwnerId(session: WindowSession, activeUrlOverride?: string): string | null {
  const activeTab = session.tabs.get(session.activeTabId)
  const activeUrl = activeUrlOverride ?? (activeTab ? getTabUrl(activeTab) : '')
  if (activeTab && isHomeUrl(activeUrl)) {
    session.lastHomeTabId = activeTab.state.id
    return activeTab.state.id
  }

  const lastHomeTab = session.lastHomeTabId ? session.tabs.get(session.lastHomeTabId) : undefined
  if (lastHomeTab && isHomeUrl(getTabUrl(lastHomeTab))) return lastHomeTab.state.id

  const firstHomeTab = [...session.tabs.values()].find((tab) => isHomeUrl(getTabUrl(tab)))
  session.lastHomeTabId = firstHomeTab?.state.id
  return firstHomeTab?.state.id ?? null
}

function getHomeTabPlaybackActivity(
  session: WindowSession,
  tab: TabRecord,
  activeUrlOverride?: string
): HomeTabPlaybackActivity {
  const activeTab = session.tabs.get(session.activeTabId)
  const activeUrl = activeUrlOverride ?? (activeTab ? getTabUrl(activeTab) : '')
  const playbackOwnerId = getHomePlaybackOwnerId(session, activeUrlOverride)
  return {
    isActiveHomeTab: tab.state.id === session.activeTabId && isHomeUrl(activeUrl),
    activeTabIsHome: isHomeUrl(activeUrl),
    isPlaybackOwner: tab.state.id === playbackOwnerId,
    persistentWallpaperId: session.persistentYoutubePlayer.wallpaperId,
    activationId: session.homePlaybackActivationId,
    windowMinimized: session.window.isMinimized(),
    tabPlayback: session.wallpaperPlaybackByTab.get(tab.state.id) ?? null,
    sharedPlayback: session.sharedWallpaperPlayback
  }
}

function getPersistentYoutubePlaybackActivity(
  session: WindowSession,
  activeUrlOverride?: string
): HomeTabPlaybackActivity {
  const activeTab = session.tabs.get(session.activeTabId)
  const activeUrl = activeUrlOverride ?? (activeTab ? getTabUrl(activeTab) : '')
  const activeTabIsHome = isHomeUrl(activeUrl)
  return {
    isActiveHomeTab: activeTabIsHome,
    activeTabIsHome,
    isPlaybackOwner: true,
    persistentWallpaperId: session.persistentYoutubePlayer.wallpaperId,
    activationId: session.homePlaybackActivationId,
    windowMinimized: session.window.isMinimized(),
    tabPlayback: null,
    sharedPlayback: null
  }
}

function sendHomeTabPlaybackActivity(
  session: WindowSession,
  tab: TabRecord,
  activeUrlOverride?: string
): void {
  const contents = tab.view?.webContents
  if (!contents || contents.isDestroyed() || !isHomeUrl(getTabUrl(tab))) return
  contents.send(
    'home:tab-playback-activity',
    getHomeTabPlaybackActivity(session, tab, activeUrlOverride)
  )
}

function broadcastHomeTabPlaybackActivity(
  session: WindowSession,
  activeUrlOverride?: string,
  activationChanged = true
): void {
  if (activationChanged) session.homePlaybackActivationId += 1
  for (const tab of session.tabs.values()) {
    sendHomeTabPlaybackActivity(session, tab, activeUrlOverride)
  }
  const persistentPlayerContents = session.persistentYoutubePlayer.webContents
  if (persistentPlayerContents) {
    persistentPlayerContents.send(
      'persistent-wallpaper:activity',
      getPersistentYoutubePlaybackActivity(session, activeUrlOverride)
    )
  }
}

function setHomeViewBackgroundsTransparent(session: WindowSession, transparent: boolean): void {
  for (const tab of session.tabs.values()) {
    const contents = tab.view?.webContents
    if (contents && !contents.isDestroyed() && isHomeUrl(getTabUrl(tab))) {
      tab.view?.setBackgroundColor(transparent ? '#00000000' : '#10131d')
    }
  }
}

function updateSessionTabVisibility(session: WindowSession, activeUrlOverride?: string): void {
  const activeTab = session.tabs.get(session.activeTabId)
  const persistentView = session.persistentYoutubePlayer.view
  const activeSettings = session.persistentYoutubePlayer.wallpaper?.settings
  const persistentWallpaperIsActive = Boolean(session.persistentYoutubePlayer.wallpaperId)
  const activeIsHome = activeTab ? isHomeUrl(activeUrlOverride ?? getTabUrl(activeTab)) : false
  const viewportVisible = session.viewport.width > 0 && session.viewport.height > 0
  const persistentBackgroundVisible =
    persistentView &&
    persistentWallpaperIsActive &&
    (activeIsHome || activeSettings?.nonHomePlayback !== 'mute-pause')

  for (const tab of session.tabs.values()) {
    const view = tab.view
    if (!view || view.webContents.isDestroyed()) continue
    view.setBounds(session.viewport)
    view.setVisible(viewportVisible && tab.state.id === session.activeTabId)
  }

  if (persistentView) {
    if (persistentBackgroundVisible && !session.window.isDestroyed()) {
      session.window.contentView.addChildView(persistentView, 0)
    }
    persistentView.setBounds(session.viewport)
    persistentView.setVisible(viewportVisible && Boolean(persistentBackgroundVisible))
  }

  if (activeTab?.view && !activeTab.view.webContents.isDestroyed()) {
    if (session.viewportOverlay) {
      session.window.contentView.addChildView(activeTab.view, persistentBackgroundVisible ? 1 : 0)
    } else {
      session.window.contentView.addChildView(activeTab.view)
    }
    activeTab.view.setVisible(viewportVisible)
  }
}

async function restorePersistentYoutube(session: WindowSession): Promise<void> {
  await synchronizePersistentYoutube(session)
}

function disposePersistentYoutubeView(session: WindowSession): void {
  const view = session.persistentYoutubePlayer.release()
  if (!view) return
  const contents = view.webContents
  if (!session.window.isDestroyed()) {
    session.window.contentView.removeChildView(view)
  }
  if (!contents.isDestroyed()) {
    viewOwners.delete(contents.id)
    contents.close()
  }
}

function createPersistentYoutubeView(
  session: WindowSession,
  wallpaper: HomeDynamicWallpaper,
  videoId: string
): void {
  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, '../preload/internal.js'),
      autoplayPolicy: autoplayPolicies[session.autoplayMode]
    }
  })
  const contents = view.webContents
  viewOwners.set(contents.id, session)
  view.setBackgroundColor('#00000000')
  view.setBounds(session.viewport)
  view.setVisible(true)
  session.window.contentView.addChildView(view, 0)
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event, url) => {
    if (!isPersistentYoutubePlayerUrl(url)) event.preventDefault()
  })
  contents.once('destroyed', () => {
    viewOwners.delete(contents.id)
    if (session.persistentYoutubePlayer.wallpaperId !== wallpaper.id) return
    disposePersistentYoutubeView(session)
    setHomeViewBackgroundsTransparent(session, false)
    updateSessionTabVisibility(session)
    broadcastHomeTabPlaybackActivity(session, undefined, false)
    reportPersistentYoutubeError(
      session,
      'El reproductor persistente de YouTube dejó de estar disponible.'
    )
  })
  session.persistentYoutubePlayer.attach(wallpaper, videoId, view)
  void contents.loadURL(PERSISTENT_YOUTUBE_PLAYER_URL).catch((error: unknown) => {
    console.error('No se pudo cargar el reproductor persistente de YouTube:', error)
    if (session.persistentYoutubePlayer.view !== view) return
    disposePersistentYoutubeView(session)
    setHomeViewBackgroundsTransparent(session, false)
    updateSessionTabVisibility(session)
    broadcastHomeTabPlaybackActivity(session, undefined, false)
    reportPersistentYoutubeError(
      session,
      'No se pudo cargar el reproductor persistente de YouTube.'
    )
  })
}

async function synchronizePersistentYoutube(
  session: WindowSession,
  state?: HomePresentationState
): Promise<boolean> {
  const presentationState = state ?? (await getHomePresentationStore().getState())
  const wallpaper = presentationState.wallpapers.find(
    (item) => item.id === presentationState.activeWallpaperId
  )
  const requiresPersistentYoutube =
    wallpaper?.kind === 'youtube' && wallpaper.settings.tabPlaybackMode === 'synchronize'
  if (!requiresPersistentYoutube || !wallpaper?.url) {
    disposePersistentYoutubeView(session)
    setHomeViewBackgroundsTransparent(session, false)
    updateSessionTabVisibility(session)
    broadcastHomeTabPlaybackActivity(session, undefined, false)
    return false
  }

  const videoId = getYouTubeVideoId(wallpaper.url)
  if (!videoId || session.window.isDestroyed()) {
    disposePersistentYoutubeView(session)
    setHomeViewBackgroundsTransparent(session, false)
    updateSessionTabVisibility(session)
    broadcastHomeTabPlaybackActivity(session, undefined, false)
    return false
  }

  if (!session.persistentYoutubePlayer.matches(wallpaper.id, videoId)) {
    disposePersistentYoutubeView(session)
    createPersistentYoutubeView(session, wallpaper, videoId)
  } else {
    const view = session.persistentYoutubePlayer.view
    if (view) session.persistentYoutubePlayer.attach(wallpaper, videoId, view)
  }
  setHomeViewBackgroundsTransparent(session, true)
  updateSessionTabVisibility(session)
  broadcastHomeTabPlaybackActivity(session, undefined, false)
  return true
}

function refreshPersistentYoutubePlayback(
  session: WindowSession,
  activeUrlOverride?: string
): void {
  updateSessionTabVisibility(session, activeUrlOverride)
  broadcastHomeTabPlaybackActivity(session, activeUrlOverride, false)
}

function reportPersistentYoutubeError(session: WindowSession, message: string): void {
  for (const tab of session.tabs.values()) {
    const contents = tab.view?.webContents
    if (contents && !contents.isDestroyed() && isHomeUrl(getTabUrl(tab))) {
      contents.send('home-wallpapers:error', message)
    }
  }
}

function isHomeBackground(value: unknown): value is BrowserHomeBackground {
  return value === 'blue' || value === 'violet' || value === 'green'
}

function getBrowserHistoryStore(): BrowserHistoryStore {
  if (!browserHistoryStore) throw new Error('El historial del navegador aún no está listo.')
  return browserHistoryStore
}

function getHomePresentationStore(): HomePresentationStore {
  if (!homePresentationStore) {
    throw new Error('El almacenamiento de presentaciones aún no está listo.')
  }
  return homePresentationStore
}

function broadcastHomePresentations(excludedWebContentsId: number): void {
  for (const browserSession of sessions.values()) {
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (
        contents &&
        contents.id !== excludedWebContentsId &&
        !contents.isDestroyed() &&
        isHomeUrl(contents.getURL())
      ) {
        contents.send('home-presentations:updated')
      }
    }
    const persistentPlayerContents = browserSession.persistentYoutubePlayer.webContents
    if (
      persistentPlayerContents &&
      persistentPlayerContents.id !== excludedWebContentsId &&
      !persistentPlayerContents.isDestroyed()
    ) {
      persistentPlayerContents.send('persistent-wallpaper:presentations-updated')
    }
  }
}

async function updateHomePresentations(
  senderId: number,
  update: () => Promise<HomePresentationState>
): Promise<HomePresentationState> {
  const state = await update()
  await Promise.all(
    [...sessions.values()].map((browserSession) =>
      synchronizePersistentYoutube(browserSession, state)
    )
  )
  broadcastHomePresentations(senderId)
  return state
}

function getHistoryOwner(sender: WebContents): WindowSession {
  if (!isHistoryUrl(sender.getURL())) {
    throw new Error('La operación solo está disponible desde la página interna del historial.')
  }
  const owner = viewOwners.get(sender.id)
  const ownsView = owner
    ? [...owner.tabs.values()].some((tab) => tab.view?.webContents === sender)
    : false
  if (!owner || owner.window.isDestroyed() || !ownsView) {
    throw new Error('La pestaña del historial ya no está disponible.')
  }
  return owner
}

function getHomeOwner(sender: WebContents): { owner: WindowSession; tab: TabRecord } {
  if (!isHomeUrl(sender.getURL())) {
    throw new Error('La operación solo está disponible desde la página principal.')
  }
  const owner = viewOwners.get(sender.id)
  const tab = owner
    ? [...owner.tabs.values()].find((item) => item.view?.webContents === sender)
    : undefined
  if (!owner || owner.window.isDestroyed() || !tab) {
    throw new Error('La pestaña de la página principal ya no está disponible.')
  }
  return { owner, tab }
}

function getSettingsOwner(sender: WebContents): WindowSession {
  const owner = sessions.get(sender.id) ?? viewOwners.get(sender.id)
  if (!owner || owner.window.isDestroyed()) {
    throw new Error('La ventana de configuración ya no está disponible.')
  }
  if (sender.id !== owner.window.webContents.id && !isSettingsUrl(sender.getURL())) {
    throw new Error('La operación solo está disponible desde la configuración del navegador.')
  }
  return owner
}

function getPersistentYoutubePlayerOwner(sender: WebContents): WindowSession {
  const owner = viewOwners.get(sender.id)
  if (
    !isPersistentYoutubePlayerUrl(sender.getURL()) ||
    !owner ||
    owner.window.isDestroyed() ||
    owner.persistentYoutubePlayer.webContents !== sender
  ) {
    throw new Error('El reproductor persistente ya no está disponible.')
  }
  return owner
}

function registerInternalProtocol(): void {
  session.defaultSession.protocol.handle('navegador', async (request) => {
    const requestUrl = new URL(request.url)
    if (requestUrl.hostname === 'wallpaper') {
      if (!isHomeUrl(request.referrer)) {
        return new Response('El recurso de fondo solo está disponible en la página principal.', {
          status: 403
        })
      }
      const wallpaperId = requestUrl.pathname.replace(/^\/+|\/+$/g, '')
      try {
        const asset = await getHomePresentationStore().getWallpaperAssetPath(wallpaperId)
        const response = await net.fetch(pathToFileURL(asset.path).toString(), {
          headers: request.headers
        })
        if (!response.ok || !response.body) {
          return new Response('No se pudo leer el video local.', { status: 404 })
        }
        const headers = new Headers(response.headers)
        headers.set('content-type', asset.mimeType)
        headers.set('cache-control', 'no-store')
        return new Response(response.body, {
          status: response.status,
          headers
        })
      } catch (error) {
        console.error('No se pudo servir el video local del fondo:', error)
        return new Response('No se pudo cargar el video del fondo.', { status: 404 })
      }
    }

    if (
      requestUrl.hostname !== 'history' &&
      requestUrl.hostname !== 'home' &&
      requestUrl.hostname !== 'settings'
    ) {
      return new Response('Página interna no encontrada.', { status: 404 })
    }

    const rendererPath =
      !requestUrl.pathname || requestUrl.pathname === '/'
        ? requestUrl.hostname === 'history'
          ? '/history.html'
          : requestUrl.hostname === 'settings'
            ? '/settings.html'
            : '/home.html'
        : requestUrl.pathname
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      const devUrl = new URL(rendererPath, process.env['ELECTRON_RENDERER_URL'])
      return net.fetch(devUrl.toString())
    }

    const rendererRoot = resolve(__dirname, '../renderer')
    let relativePath: string
    try {
      relativePath = decodeURIComponent(rendererPath).replace(/^[/\\]+/, '')
    } catch {
      return new Response('La ruta interna no es válida.', { status: 400 })
    }
    if (!relativePath) relativePath = 'history.html'

    const filePath = resolve(rendererRoot, relativePath)
    const resolvedRelativePath = relative(rendererRoot, filePath)
    if (resolvedRelativePath.startsWith('..') || isAbsolute(resolvedRelativePath)) {
      return new Response('La ruta interna no está permitida.', { status: 403 })
    }

    try {
      return await net.fetch(pathToFileURL(filePath).toString())
    } catch (error) {
      console.error(`No se pudo servir el recurso interno "${relativePath}":`, error)
      return new Response('No se pudo cargar el recurso interno.', { status: 404 })
    }
  })
}

function registerSiteCertificateListener(): void {
  app.on(
    'certificate-error',
    (_event, contents, url, error, certificate, _callback, isMainFrame) => {
      if (!isMainFrame) return
      const origin = getWebOrigin(url)
      const owner = viewOwners.get(contents.id)
      if (!origin || !owner) return

      certificateFailures.set(contents.id, {
        origin,
        details: {
          error,
          subjectName: certificate.subjectName,
          issuerName: certificate.issuerName,
          fingerprint: certificate.fingerprint,
          validExpiry: certificate.validExpiry
        }
      })
      validatedOrigins.delete(contents.id)
      const tab = [...owner.tabs.values()].find((item) => item.view?.webContents.id === contents.id)
      if (tab && !owner.window.isDestroyed()) {
        owner.window.webContents.send('browser:site-security-updated', tab.state.id)
      }
    }
  )
}

function createView(session: WindowSession, tab: TabRecord): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, '../preload/internal.js'),
      autoplayPolicy: autoplayPolicies[session.autoplayMode]
    }
  })
  tab.view = view
  session.window.contentView.addChildView(view)
  view.setBounds(session.viewport)
  view.setVisible(true)

  const contents = view.webContents
  contents.setAudioMuted(tab.state.audioMuted)
  viewOwners.set(contents.id, session)
  const getOwner = (): WindowSession => viewOwners.get(contents.id) ?? session
  attachPlayerFullscreen(contents, getOwner, tab.state.id)
  contents.on('did-redirect-navigation', () => {
    if (!tab.restoringTimelineNavigation) markAutomaticTimelineNavigation(tab)
  })
  contents.on('did-start-navigation', (_event, url, isInPlace, isMainFrame) => {
    const owner = getOwner()
    if (isMainFrame && !isInPlace) {
      clearCinematicLighting(owner, tab)
      validatedOrigins.delete(contents.id)
      certificateFailures.delete(contents.id)
    }
    if (isMainFrame && owner.activeTabId === tab.state.id) {
      broadcastHomeTabPlaybackActivity(owner, url)
      refreshPersistentYoutubePlayback(owner, url)
    }
  })
  contents.on('did-finish-load', () => {
    const owner = getOwner()
    const origin = getWebOrigin(contents.getURL())
    if (origin) {
      validatedOrigins.set(contents.id, origin)
      if (!owner.window.isDestroyed()) {
        owner.window.webContents.send('browser:site-security-updated', tab.state.id)
      }
    }
    if (isHomeUrl(contents.getURL())) {
      if (owner.persistentYoutubePlayer.wallpaperId) view.setBackgroundColor('#00000000')
      sendHomeTabPlaybackActivity(owner, tab)
    }
  })
  let faviconFallbackTimer: NodeJS.Timeout | undefined
  let navigationVersion = 0
  const cancelFaviconFallback = (): void => {
    if (faviconFallbackTimer) clearTimeout(faviconFallbackTimer)
    faviconFallbackTimer = undefined
  }
  attachBrowserShortcuts(contents, getOwner)
  const isCurrentView = (): boolean => tab.view === view
  const onBeforeInputEvent = (
    _event: Electron.Event,
    input: Electron.Input
  ): void => {
    const isPointerGesture = input.type === 'mouseDown'
    const isKeyboardGesture =
      input.type === 'keyDown' &&
      (input.key === 'Enter' ||
        input.key === ' ' ||
        input.key === 'Backspace' ||
        input.key === 'ArrowLeft' ||
        input.key === 'ArrowRight')
    if (isPointerGesture || isKeyboardGesture) markManualTimelineNavigation(tab)
  }
  const syncAudioState = (audible = contents.isCurrentlyAudible()): void => {
    if (!isCurrentView() || contents.isDestroyed()) return
    const audioMuted = contents.isAudioMuted()
    if (tab.state.audioPlaying === audible && tab.state.audioMuted === audioMuted) return
    updateTabAudioState(getOwner(), tab, { audioPlaying: audible, audioMuted })
  }
  const onAudioStateChanged = (
    event: Electron.Event<Electron.WebContentsAudioStateChangedEventParams>
  ): void => syncAudioState(event.audible)
  const onMediaStateChanged = (): void => {
    syncAudioState()
  }
  const removeAudioListeners = (): void => {
    contents.removeListener('audio-state-changed', onAudioStateChanged)
    contents.removeListener('media-started-playing', onMediaStateChanged)
    contents.removeListener('media-paused', onMediaStateChanged)
    contents.removeListener('before-input-event', onBeforeInputEvent)
  }
  contents.on('audio-state-changed', onAudioStateChanged)
  contents.on('media-started-playing', onMediaStateChanged)
  contents.on('media-paused', onMediaStateChanged)
  contents.on('before-input-event', onBeforeInputEvent)
  syncAudioState()
  contents.once('destroyed', () => {
    removeAudioListeners()
    const owner = getOwner()
    clearCinematicLighting(owner, tab)
    viewOwners.delete(contents.id)
    certificateFailures.delete(contents.id)
    validatedOrigins.delete(contents.id)
    cancelFaviconFallback()
    if (owner.playerFullscreenTabId === tab.state.id) {
      owner.playerFullscreenTabId = null
      sendPlayerFullscreenState(owner, false)
    }
  })
  contents.on('did-start-navigation', (_event, navigationUrl, isInPlace, isMainFrame) => {
    if (!isMainFrame) return
    navigationVersion += 1
    cancelFaviconFallback()
    if (navigationUrl !== tab.errorPageUrl) {
      tab.failedNavigationUrl = undefined
      tab.errorPageUrl = undefined
    }
    if (!isInPlace) {
      tab.historyVisitId = undefined
      tab.historyEntryIndex = undefined
      tab.historyVisitUrl = undefined
      tab.reloadingTimelineNavigation = false
    }
    if (isInPlace || sameNavigationUrl(tab.state.url, navigationUrl)) return
    tab.lastTimelineNavigationUrl = undefined
    updateTab(getOwner(), tab, { favicon: '', faviconCandidates: undefined })
  })
  contents.on('will-redirect', (_event, navigationUrl, isInPlace, isMainFrame) => {
    if (!isCurrentView() || !isMainFrame) return
    navigationVersion += 1
    cancelFaviconFallback()
    if (isInPlace || sameNavigationUrl(tab.state.url, navigationUrl)) return
    updateTab(getOwner(), tab, { favicon: '', faviconCandidates: undefined })
  })
  contents.on('did-start-loading', () => {
    if (isCurrentView()) updateTab(getOwner(), tab, { loading: true })
  })
  contents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isCurrentView() || !isMainFrame || errorCode === -3 || !isHttpUrl(validatedURL)) return

    const owner = getOwner()
    const errorPage = createNavigationErrorPage(validatedURL, errorDescription)
    const errorPageUrl = `data:text/html;charset=utf-8,${encodeURIComponent(errorPage)}`
    tab.failedNavigationUrl = validatedURL
    tab.errorPageUrl = errorPageUrl
    updateTab(owner, tab, {
      url: validatedURL,
      title: 'No se puede acceder a este sitio web',
      loading: false,
      canGoBack: contents.navigationHistory.canGoBack(),
      canGoForward: contents.navigationHistory.canGoForward()
    })
    void contents.loadURL(errorPageUrl).catch((error: unknown) => {
      if (tab.errorPageUrl !== errorPageUrl) return
      console.error('No se pudo mostrar la página de error de navegación:', error)
      tab.failedNavigationUrl = undefined
      tab.errorPageUrl = undefined
      updateTab(owner, tab, { loading: false })
    })
  })
  contents.on('did-stop-loading', () => {
    const owner = getOwner()
    const currentUrl = contents.getURL()
    const showingErrorPage = currentUrl === tab.errorPageUrl
    if (!showingErrorPage) recordLocalHistoryVisit(tab, currentUrl)
    if (tab.reloadingTimelineNavigation) {
      tab.reloadingTimelineNavigation = false
      tab.manualReloadPending = false
      if (!showingErrorPage) {
        recordHistoryActivity(owner, 'page_reloaded', tab, {
          url: currentUrl,
          title: contents.getTitle() || tab.state.title
        })
      }
    }
    if (isCurrentView()) {
      updateTab(owner, tab, {
        loading: false,
        canGoBack: contents.navigationHistory.canGoBack(),
        canGoForward: contents.navigationHistory.canGoForward()
      })
    }
    const pageUrl = contents.getURL()
    if (tab.state.faviconCandidates?.length || !isHttpUrl(pageUrl)) return
    const expectedNavigation = navigationVersion
    faviconFallbackTimer = setTimeout(() => {
      faviconFallbackTimer = undefined
      if (
        !isCurrentView() ||
        expectedNavigation !== navigationVersion ||
        contents.getURL() !== pageUrl ||
        tab.state.faviconCandidates?.length
      ) {
        return
      }
      const faviconCandidates = resolveFaviconCandidates([], pageUrl)
      updateTab(getOwner(), tab, {
        favicon: faviconCandidates[0] ?? '',
        faviconCandidates
      })
      if (tab.historyVisitId && faviconCandidates[0]) {
        getBrowserHistoryStore().updateVisitFavicon(
          tab.historyVisitId,
          pageUrl,
          faviconCandidates[0]
        )
        broadcastHistoryUpdated()
      }
    }, 350)
  })
  contents.on('did-navigate', (_event, url) => {
    if (contents.getURL() === tab.errorPageUrl) return
    if (tab.restoringTimelineNavigation || tab.restoringTimelineUrl !== undefined) {
      recordLocalHistoryVisit(tab, url)
      return
    }
    const owner = getOwner()
    updateTab(owner, tab, {
      url: isHomeUrl(url) ? HOME_URL : url,
      title: contents.getTitle() || tab.state.title,
      canGoBack: contents.navigationHistory.canGoBack(),
      canGoForward: contents.navigationHistory.canGoForward()
    })
    const navigationSource = tab.timelineNavigationSource ?? 'manual'
    clearTimelineNavigationSource(tab)
    recordHistoryVisit(tab, url, navigationSource)
    if (owner.activeTabId === tab.state.id) broadcastHomeTabPlaybackActivity(owner, url)
  })
  contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (contents.getURL() === tab.errorPageUrl) return
    if (tab.restoringTimelineNavigation || tab.restoringTimelineUrl !== undefined) return
    if (isMainFrame) {
      const entryIndex = contents.navigationHistory.getActiveIndex()
      const previousUrl = tab.state.url
      const changedUrl =
        isHttpUrl(url) &&
        !isHomeUrl(url) &&
        !isHistoryUrl(url) &&
        !sameNavigationUrl(previousUrl, url)
      tab.historyEntryIndex = entryIndex
      const owner = getOwner()
      updateTab(owner, tab, {
        url: isHomeUrl(url) ? HOME_URL : url,
        canGoBack: contents.navigationHistory.canGoBack(),
        canGoForward: contents.navigationHistory.canGoForward()
      })
      if (changedUrl) {
        recordLocalHistoryVisit(tab, url)
        tab.lastTimelineNavigationUrl = undefined
        const navigationSource = tab.timelineNavigationSource ?? 'automatic'
        clearTimelineNavigationSource(tab)
        recordHistoryActivity(owner, 'navigation', tab, {
          url,
          title: contents.getTitle() || tab.state.title,
          navigationSource
        })
      }
    }
  })
  contents.on('did-finish-load', () => {
    if (contents.getURL() === tab.errorPageUrl) return
    const restoringTimelineNavigation =
      tab.restoringTimelineNavigation || tab.restoringTimelineUrl !== undefined
    if (restoringTimelineNavigation) {
      recordLocalHistoryVisit(tab, contents.getURL())
      tab.restoringTimelineNavigation = false
      tab.restoringTimelineUrl = undefined
      return
    }
    const navigationSource = tab.timelineNavigationSource ?? 'manual'
    clearTimelineNavigationSource(tab)
    recordHistoryVisit(tab, contents.getURL(), navigationSource)
  })
  contents.on('page-title-updated', (_event, title) => {
    if (!isCurrentView() || !title || contents.getURL() === tab.errorPageUrl) return
    updateTab(getOwner(), tab, { title })
    if (tab.historyVisitId) {
      getBrowserHistoryStore().updateVisitTitle(tab.historyVisitId, title)
      broadcastHistoryUpdated()
    }
  })
  contents.on('page-favicon-updated', (_event, favicons) => {
    if (!isCurrentView()) return
    cancelFaviconFallback()
    const faviconCandidates = resolveFaviconCandidates(favicons, contents.getURL())
    const faviconUrl = faviconCandidates[0]
    updateTab(getOwner(), tab, {
      favicon: faviconUrl ?? '',
      faviconCandidates
    })
    if (tab.historyVisitId && faviconUrl) {
      getBrowserHistoryStore().updateVisitFavicon(tab.historyVisitId, contents.getURL(), faviconUrl)
      broadcastHistoryUpdated()
    }
  })
  contents.on('will-navigate', (event, url) => {
    if (
      !isHttpUrl(url) &&
      !isHistoryUrl(url) &&
      !isHomeUrl(url) &&
      !isSettingsUrl(url) &&
      url !== tab.errorPageUrl
    ) {
      event.preventDefault()
    }
  })
  contents.on('context-menu', (_event, params) => {
    if (!isCurrentView()) return
    const owner = getOwner()
    Menu.buildFromTemplate([
      {
        label: 'Inspeccionar elemento',
        click: () => contents.inspectElement(params.x, params.y)
      }
    ]).popup({ window: owner.window })
  })
  contents.setWindowOpenHandler(({ url }) => {
    if (!isCurrentView()) return { action: 'deny' }
    const owner = getOwner()
    const currentOrigin = getWebOrigin(contents.getURL())
    if (currentOrigin && !getSitePermission(currentOrigin, 'popups')) {
      return { action: 'deny' }
    }
    let target: string
    try {
      target = resolveAddress(url, owner)
    } catch (error) {
      console.error('Se bloqueó la apertura de una dirección no permitida:', error)
      return { action: 'deny' }
    }
    const nextTab = addTab(owner, false)
    void navigate(owner, nextTab.id, target).catch((error: unknown) => {
      console.error('No se pudo abrir la nueva pestaña:', error)
    })
    return { action: 'deny' }
  })

  return view
}

function transferTabRecord(
  source: WindowSession,
  destination: WindowSession,
  tabId: string,
  beforeTabId?: string,
  groupId: string | null = null
): BrowserOrganization {
  const tab = source.tabs.get(tabId)
  if (!tab) throw new Error('La pestaña ya no existe.')
  if (source === destination) return moveTabRecord(source, tabId, groupId, beforeTabId)
  if (destination.window.isDestroyed())
    throw new Error('La ventana de destino ya no está disponible.')
  if (groupId && !destination.groups.some((group) => group.id === groupId)) {
    throw new Error('El grupo de pestañas de destino ya no existe.')
  }
  if (beforeTabId && !destination.tabs.has(beforeTabId)) {
    throw new Error('La posición de destino ya no está disponible.')
  }

  const view = tab.view
  if (view && !view.webContents.isDestroyed()) {
    source.window.contentView.removeChildView(view)
    try {
      destination.window.contentView.addChildView(view)
    } catch (error) {
      source.window.contentView.addChildView(view)
      throw error
    }
  }

  const wasActive = source.activeTabId === tabId
  if (source.playerFullscreenTabId === tabId) leavePlayerFullscreen(source)
  source.tabs.delete(tabId)
  source.wallpaperPlaybackByTab.delete(tabId)
  if (source.lastHomeTabId === tabId) source.lastHomeTabId = undefined
  source.groups = source.groups.filter((group) =>
    [...source.tabs.values()].some((item) => item.state.groupId === group.id)
  )

  tab.state = { ...tab.state, groupId: groupId ?? undefined }
  const destinationTabs = [...destination.tabs.values()]
  const insertionIndex = beforeTabId
    ? destinationTabs.findIndex((item) => item.state.id === beforeTabId)
    : destinationTabs.length
  destinationTabs.splice(insertionIndex < 0 ? destinationTabs.length : insertionIndex, 0, tab)
  destination.tabs = new Map(destinationTabs.map((item) => [item.state.id, item]))

  if (view && !view.webContents.isDestroyed()) viewOwners.set(view.webContents.id, destination)
  setActiveTab(destination, tabId)
  updateSessionTabVisibility(destination)
  const sourceIsEmpty = source.tabs.size === 0
  if (sourceIsEmpty) {
    source.activeTabId = ''
  } else if (wasActive) {
    const nextTab = [...source.tabs.values()].at(-1)!
    setActiveTab(source, nextTab.state.id)
  }

  if (!sourceIsEmpty) {
    updateSessionTabVisibility(source)
    refreshPersistentYoutubePlayback(source)
    sendGroupsUpdated(source)
    sendOrganizationUpdated(source)
  }
  refreshPersistentYoutubePlayback(destination)
  sendGroupsUpdated(destination)
  sendOrganizationUpdated(destination)
  persistSession(source)
  persistSession(destination)
  void synchronizeTabGroups(source)
  void synchronizeTabGroups(destination)
  if (sourceIsEmpty) source.window.close()
  return getOrganization(destination)
}

async function moveTabGroupToNewWindow(
  source: WindowSession,
  groupId: string
): Promise<void> {
  const group = source.groups.find((item) => item.id === groupId)
  if (!group) throw new Error('El grupo de pestañas ya no existe.')
  const tabs = [...source.tabs.values()].filter((tab) => tab.state.groupId === groupId)
  if (tabs.length === 0) throw new Error('El grupo no contiene pestañas para mover.')

  const previousActiveTabId = source.activeTabId
  const previousTabOrder = [...source.tabs.keys()]
  const previousGroupIndex = source.groups.findIndex((item) => item.id === groupId)
  const fallbackTab =
    source.tabs.size === tabs.length ? addTab(source) : undefined
  const detachedWindow = createWindow(undefined, undefined, false)
  const destination = sessions.get(detachedWindow.webContents.id)
  if (!destination) {
    detachedWindow.close()
    throw new Error('No se pudo inicializar la ventana de destino.')
  }

  destination.groups.push({ ...group, tabIds: [] })
  const movedTabIds: string[] = []
  try {
    for (const tab of tabs) {
      transferTabRecord(source, destination, tab.state.id, undefined, groupId)
      movedTabIds.push(tab.state.id)
    }
  } catch (error) {
    const rollbackErrors: unknown[] = []
    if (!source.groups.some((item) => item.id === groupId)) {
      source.groups.splice(
        Math.min(previousGroupIndex, source.groups.length),
        0,
        { ...group, tabIds: [] }
      )
    }
    const rollbackTabIds = [...movedTabIds].sort(
      (left, right) => previousTabOrder.indexOf(left) - previousTabOrder.indexOf(right)
    )
    for (const tabId of rollbackTabIds) {
      try {
        const previousIndex = previousTabOrder.indexOf(tabId)
        const nextTabId = previousTabOrder
          .slice(previousIndex + 1)
          .find((candidateId) => source.tabs.has(candidateId))
        const beforeTabId =
          nextTabId ?? (fallbackTab && source.tabs.has(fallbackTab.id) ? fallbackTab.id : undefined)
        transferTabRecord(destination, source, tabId, beforeTabId, groupId)
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError)
      }
    }
    if (fallbackTab && source.tabs.has(fallbackTab.id)) {
      try {
        await closeTabRecord(source, fallbackTab.id, false)
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError)
      }
    }
    if (source.tabs.has(previousActiveTabId)) setActiveTab(source, previousActiveTabId)
    if (rollbackErrors.length > 0) {
      persistSession(source)
      persistSession(destination)
      if (!detachedWindow.isDestroyed()) detachedWindow.focus()
      throw new AggregateError(rollbackErrors, 'No se pudo revertir el movimiento del grupo.', {
        cause: error
      })
    }
    destination.groups = destination.groups.filter((item) => item.id !== groupId)
    if (!detachedWindow.isDestroyed()) detachedWindow.close()
    throw error
  }

  const activeTabId = tabs.some((tab) => tab.state.id === previousActiveTabId)
    ? previousActiveTabId
    : tabs[0].state.id
  setActiveTab(destination, activeTabId, false)
  updateSessionTabVisibility(destination)
  destination.window.focus()
  await synchronizeTabGroups(source)
  await synchronizeTabGroups(destination)
  broadcastSavedTabGroupsUpdated()
}

function isOverBrowserTabStrip(screenX: number, screenY: number): boolean {
  return [...sessions.values()].some(({ window }) => {
    if (window.isDestroyed()) return false
    const bounds = window.getBounds()
    return (
      screenX >= bounds.x &&
      screenX < bounds.x + bounds.width &&
      screenY >= bounds.y &&
      screenY < bounds.y + 48
    )
  })
}

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

function normalizeNavigationUrl(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href
  } catch {
    return undefined
  }
  return undefined
}

function clearTimelineNavigationSource(tab: TabRecord): void {
  if (tab.timelineNavigationSourceTimer) {
    clearTimeout(tab.timelineNavigationSourceTimer)
    tab.timelineNavigationSourceTimer = undefined
  }
  tab.timelineNavigationSource = undefined
}

function markManualTimelineNavigation(tab: TabRecord, timeoutMs = 1500): void {
  if (tab.timelineNavigationSourceTimer) clearTimeout(tab.timelineNavigationSourceTimer)
  tab.timelineNavigationSource = 'manual'
  tab.timelineNavigationSourceTimer = setTimeout(() => {
    if (tab.timelineNavigationSource === 'manual') {
      tab.timelineNavigationSource = undefined
      tab.timelineNavigationSourceTimer = undefined
    }
  }, timeoutMs)
}

function markAutomaticTimelineNavigation(tab: TabRecord): void {
  if (tab.timelineNavigationSourceTimer) clearTimeout(tab.timelineNavigationSourceTimer)
  tab.timelineNavigationSourceTimer = undefined
  tab.timelineNavigationSource = 'automatic'
}

function markManualPageReload(tab: TabRecord): void {
  markManualTimelineNavigation(tab)
  tab.manualReloadPending = true
  tab.reloadingTimelineNavigation = true
}

function deduplicateTimelineNavigationEvents(events: RemoteHistoryEvent[]): RemoteHistoryEvent[] {
  const lastUrlByTab = new Map<string, string>()
  const uniqueEvents: RemoteHistoryEvent[] = []

  for (const event of [...events].reverse()) {
    if (event.type === 'navigation' && event.tabId && event.url) {
      const normalizedUrl = normalizeNavigationUrl(event.url)
      const tabKey = `${event.sessionId}:${event.tabId}`
      if (normalizedUrl && lastUrlByTab.get(tabKey) === normalizedUrl) continue
      if (normalizedUrl) lastUrlByTab.set(tabKey, normalizedUrl)
    }
    uniqueEvents.push(event)
  }

  return uniqueEvents.reverse()
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }
    return entities[character]!
  })
}

function createNavigationErrorPage(url: string, errorDescription: string): string {
  const host = new URL(url).hostname
  const errorCode = errorDescription.replace(/^net::/, '')
  const diagnosticCode =
    errorCode === 'ERR_NAME_NOT_RESOLVED' ? 'DNS_PROBE_FINISHED_NXDOMAIN' : errorCode
  const details =
    errorCode === 'ERR_NAME_NOT_RESOLVED'
      ? `Comprueba si hay un error de escritura en ${escapeHtml(host)}.`
      : `No se pudo cargar ${escapeHtml(host)}. Comprueba tu conexión e inténtalo de nuevo.`

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>No se puede acceder a este sitio web</title>
  <style>
    :root { color-scheme: dark; font-family: Arial, sans-serif; background: #202124; color: #e8eaed; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; padding: min(17vh, 130px) 28px 48px; }
    main { width: min(100%, 465px); margin: 0 auto; }
    svg { display: block; width: 28px; height: 32px; margin-bottom: 38px; color: #9aa0a6; }
    h1 { margin: 0 0 16px; font-size: 24px; font-weight: 500; line-height: 1.35; }
    p { margin: 0 0 14px; color: #9aa0a6; font-size: 13px; line-height: 1.55; }
    .code { margin-top: 20px; font-size: 11px; }
    a { display: inline-block; margin-top: 28px; padding: 11px 20px; border-radius: 20px; background: #8ab4f8; color: #202124; font-size: 13px; text-decoration: none; }
    a:hover { background: #aecbfa; }
    a:focus-visible { outline: 2px solid #e8eaed; outline-offset: 3px; }
  </style>
</head>
<body>
  <main>
    <svg aria-hidden="true" viewBox="0 0 28 32" fill="none">
      <path d="M3 1.5h15l7 7V30H3z" stroke="currentColor" stroke-width="2"/>
      <path d="M18 2v7h7M9 19h.01M19 19h.01M9 24c2-3 8-3 10 0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
    <h1>No se puede acceder a este sitio web</h1>
    <p>${details}</p>
    <p>Si está escrito correctamente, prueba a ejecutar el diagnóstico de red de Windows.</p>
    <p class="code">${escapeHtml(diagnosticCode)}</p>
    <a href="${escapeHtml(url)}" onclick="window.location.replace(this.href); return false;">Volver a cargar</a>
  </main>
</body>
</html>`
}

function sameNavigationUrl(left: string, right: string): boolean {
  const normalizedLeft = normalizeNavigationUrl(left)
  return normalizedLeft !== undefined && normalizedLeft === normalizeNavigationUrl(right)
}

function resolveFaviconCandidates(favicons: string[], pageUrl: string): string[] {
  const candidates = new Set<string>()
  const fallback = isHttpUrl(pageUrl) ? new URL('/favicon.ico', pageUrl).href : undefined
  for (const favicon of favicons) {
    try {
      const url = new URL(favicon, pageUrl)
      if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'data:') {
        if (url.href !== fallback) candidates.add(url.href)
      }
    } catch {
      continue
    }
  }

  if (fallback) candidates.add(fallback)
  return [...candidates]
}

function isBrowserSourceId(value: unknown): value is BrowserSourceId {
  return (
    value === 'chrome-stable' ||
    value === 'chrome-beta' ||
    value === 'chrome-dev' ||
    value === 'chromium'
  )
}

function isBrowserImportRequest(value: unknown): value is BrowserImportRequest {
  if (typeof value !== 'object' || value === null || !('categories' in value)) return false
  const request = value as Partial<BrowserImportRequest>
  const categories: BrowserImportCategory[] = [
    'bookmarks',
    'history',
    'search-engines',
    'settings',
    'autofill',
    'passwords',
    'open-tabs'
  ]
  return (
    isBrowserSourceId(request.browserId) &&
    typeof request.profileId === 'string' &&
    request.profileId.length <= 64 &&
    Array.isArray(request.categories) &&
    request.categories.length > 0 &&
    request.categories.every((category) => categories.includes(category))
  )
}

function updateDefaultSearchEngine(engineId: string): BrowserSearchSettings {
  const selectedEngine = currentSearchEngines.find((engine) => engine.id === engineId)
  if (!selectedEngine) throw new Error('El proveedor de búsqueda seleccionado no está disponible.')

  currentDefaultSearchEngineId = resolveSearchEngineId(currentSearchEngines, selectedEngine.id)
  currentSearchEngines = currentSearchEngines.map((engine) => ({
    ...engine,
    isDefault: engine.id === currentDefaultSearchEngineId
  }))
  const settings = getSearchSettings(currentSearchEngines, currentDefaultSearchEngineId)

  for (const browserSession of sessions.values()) {
    browserSession.searchEngines = settings.searchEngines.map((engine) => ({ ...engine }))
    browserSession.defaultSearchEngineId = settings.defaultSearchEngineId
    persistSession(browserSession)
    if (browserSession.window.isDestroyed()) continue
    browserSession.window.webContents.send('browser:settings-updated')
    for (const tab of browserSession.tabs.values()) {
      if (isHomeUrl(tab.state.url) && tab.view && !tab.view.webContents.isDestroyed()) {
        tab.view.webContents.send('home:search-settings-updated', settings)
      }
    }
  }
  return settings
}

function applyImportedPreferences(result: BrowserImportResult): void {
  const importedHomeUrl = result.homeUrl && isHttpUrl(result.homeUrl) ? result.homeUrl : ''
  const hasImportedHomeSetting = result.homeUrlIsNewTab === true || Boolean(importedHomeUrl)
  if (result.searchEngines.length === 0 && !hasImportedHomeSetting) return

  const engines = [...currentSearchEngines]
  let defaultEngineId = currentDefaultSearchEngineId
  for (const importedEngine of result.searchEngines) {
    const searchUrl = normalizeSearchTemplate(importedEngine.searchUrl)
    if (!isHttpUrl(searchUrl.replace('{searchTerms}', 'search'))) continue
    const existing = engines.find(
      (engine) => engine.searchUrl.replace(/\{searchTerms\}|%s/g, '{searchTerms}') === searchUrl
    )
    const engine = existing ?? { ...importedEngine, searchUrl }
    if (!existing) engines.push(engine)
    if (importedEngine.isDefault) defaultEngineId = engine.id
  }

  currentSearchEngines = engines.map((engine) => ({
    ...engine,
    isDefault: engine.id === defaultEngineId
  }))
  currentDefaultSearchEngineId = defaultEngineId
  if (hasImportedHomeSetting) {
    currentHomeUrl = result.homeUrlIsNewTab ? '' : importedHomeUrl
  }
  for (const browserSession of sessions.values()) {
    browserSession.searchEngines = currentSearchEngines
    browserSession.defaultSearchEngineId = currentDefaultSearchEngineId
    browserSession.homeUrl = currentHomeUrl
    persistSession(browserSession)
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('browser:settings-updated')
    }
  }
}

function applyImportedBookmarks(result: BrowserImportResult): void {
  if (result.bookmarks.length === 0) return
  for (const browserSession of sessions.values()) {
    const map = new Map(browserSession.homeBookmarks.map((bookmark) => [bookmark.url, bookmark]))
    for (const bookmark of result.bookmarks) {
      if (!map.has(bookmark.url)) map.set(bookmark.url, bookmark)
    }
    browserSession.homeBookmarks = [...map.values()]
    broadcastHomeBookmarks(browserSession)
  }
}

function recreateTabView(session: WindowSession, tab: TabRecord): void {
  const oldView = tab.view
  if (!oldView) return
  if (oldView.webContents.isDestroyed()) {
    tab.view = undefined
    return
  }

  const oldContents = oldView.webContents
  const entries = oldContents.navigationHistory.getAllEntries()
  const activeIndex = oldContents.navigationHistory.getActiveIndex()
  const failedNavigationUrl =
    oldContents.getURL() === tab.errorPageUrl ? tab.failedNavigationUrl : undefined
  const currentUrl = failedNavigationUrl ?? oldContents.getURL()
  if (isHttpUrl(currentUrl) && currentUrl !== tab.state.url) {
    updateTab(session, tab, { url: currentUrl })
  }
  const internalPageUrl =
    isHistoryUrl(currentUrl) || isHomeUrl(currentUrl) || isSettingsUrl(currentUrl)
      ? currentUrl
      : undefined

  const restorableEntries = entries.filter((entry) => isHttpUrl(entry.url))
  const restoredIndex =
    entries.slice(0, activeIndex + 1).filter((entry) => isHttpUrl(entry.url)).length - 1
  if (session.playerFullscreenTabId === tab.state.id) leavePlayerFullscreen(session, false)
  const newView = createView(session, tab)
  newView.setVisible(false)
  newView.setBounds(session.viewport)
  session.window.contentView.removeChildView(oldView)
  oldContents.close()
  newView.setVisible(
    tab.state.id === session.activeTabId &&
      session.viewport.width > 0 &&
      session.viewport.height > 0
  )
  refreshPersistentYoutubePlayback(session)
  broadcastHomeTabPlaybackActivity(session)

  const reportFailure = (error: unknown): void => {
    console.error(`No se pudo restaurar el historial de "${tab.state.title}":`, error)
    if (!session.window.isDestroyed()) {
      session.window.webContents.send(
        'browser:autoplay-restore-error',
        `No se pudo restaurar completamente la pestaña "${tab.state.title}".`
      )
    }
  }

  if (internalPageUrl) {
    void newView.webContents.loadURL(internalPageUrl).catch(reportFailure)
    return
  }

  if (failedNavigationUrl) {
    void newView.webContents.loadURL(failedNavigationUrl).catch((error: unknown) => {
      if (!tab.errorPageUrl) reportFailure(error)
    })
    return
  }

  if (restorableEntries.length && restoredIndex >= 0) {
    void newView.webContents.navigationHistory
      .restore({ entries: restorableEntries, index: restoredIndex })
      .catch(reportFailure)
  } else if (isHttpUrl(tab.state.url)) {
    void newView.webContents.loadURL(tab.state.url).catch(reportFailure)
  }
}

function applyAutoplayMode(mode: AutoplayMode): {
  autoplayMode: AutoplayMode
  recreatedTabCount: number
} {
  if (!isAutoplayMode(mode)) throw new Error('La política de reproducción automática no es válida.')
  if (mode === currentAutoplayMode) return { autoplayMode: mode, recreatedTabCount: 0 }

  currentAutoplayMode = mode
  for (const browserSession of sessions.values()) browserSession.autoplayMode = mode

  let recreatedTabCount = 0
  for (const browserSession of sessions.values()) {
    for (const tab of browserSession.tabs.values()) {
      if (!tab.view) continue
      try {
        recreateTabView(browserSession, tab)
        recreatedTabCount += 1
      } catch (error) {
        console.error(`No se pudo aplicar autoplay a "${tab.state.title}":`, error)
        if (!browserSession.window.isDestroyed()) {
          browserSession.window.webContents.send(
            'browser:autoplay-restore-error',
            `No se pudo recrear la vista de "${tab.state.title}".`
          )
        }
      }
    }
    persistSession(browserSession)
  }
  return { autoplayMode: mode, recreatedTabCount }
}

async function navigate(session: WindowSession, tabId: string, input: string): Promise<void> {
  const tab = session.tabs.get(tabId)
  if (!tab) throw new Error('La pestaña ya no existe.')

  const url = resolveAddress(input, session)
  tab.restoringTimelineNavigation = false
  tab.restoringTimelineUrl = undefined
  tab.failedNavigationUrl = undefined
  tab.errorPageUrl = undefined
  markManualTimelineNavigation(tab)
  if (tab.view?.webContents.isDestroyed()) tab.view = undefined
  const view = tab.view ?? createView(session, tab)
  if (session.playerFullscreenTabId === tabId) leavePlayerFullscreen(session)
  setActiveTab(session, tabId)
  refreshPersistentYoutubePlayback(session, url)
  broadcastHomeTabPlaybackActivity(session, url)
  view.setBounds(session.viewport)

  try {
    await view.webContents.loadURL(url)
    const navigationSource = tab.timelineNavigationSource ?? 'manual'
    clearTimelineNavigationSource(tab)
    recordHistoryVisit(tab, view.webContents.getURL(), navigationSource)
  } catch (error) {
    if (tab.errorPageUrl) return
    updateTab(session, tab, { loading: false })
    throw error
  }
}

function createWindow(
  restoredState?: PersistedBrowserState,
  restoredWindow?: PersistedWindowState,
  createInitialTab = true
): BrowserWindow {
  browserHistoryQuitting = false
  const startsBrowserHistorySession = activeBrowserHistorySessionId === undefined
  const historySessionId = activeBrowserHistorySessionId ?? randomUUID()
  const window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 720,
    minHeight: 480,
    frame: false,
    titleBarStyle: 'hidden',
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  activeBrowserHistorySessionId = historySessionId
  const windowId = window.webContents.id
  const session: WindowSession = {
    window,
    restoreId: restoredWindow?.id ?? randomUUID(),
    workspaceContextId: restoredWindow?.workspaceContextId ?? randomUUID(),
    workspaceId: restoredWindow?.workspaceId ?? null,
    historySessionId,
    historyWindowId: randomUUID(),
    tabs: new Map(
      (restoredWindow?.tabs ?? restoredState?.tabs ?? []).map((state) => [
        state.id,
        { state: { ...state }, restoringTimelineNavigation: true }
      ])
    ),
    groups: restoredWindow?.groups ?? restoredState?.groups ?? [],
    savedGroups: restoredWindow?.savedGroups ?? restoredState?.savedGroups ?? [],
    activeTabId: restoredWindow?.activeTabId ?? restoredState?.activeTabId ?? '',
    playerFullscreenTabId: null,
    viewport: { x: 0, y: 109, width: 1180, height: 671 },
    viewportOverlay: false,
    downloads: [],
    autoplayMode: restoredState?.autoplayMode ?? currentAutoplayMode,
    searchEngines: restoredState?.searchEngines ?? currentSearchEngines,
    defaultSearchEngineId: restoredState?.defaultSearchEngineId ?? currentDefaultSearchEngineId,
    homeUrl: restoredState?.homeUrl ?? currentHomeUrl,
    homeBookmarks: [],
    homeBackground: currentHomeBackground,
    homePlaybackActivationId: 0,
    wallpaperPlaybackByTab: new Map(),
    sharedWallpaperPlayback: null,
    persistentYoutubePlayer: new PersistentYoutubePlaybackManager()
  }
  activeBrowserHistorySession = session
  sessions.set(windowId, session)
  if (startsBrowserHistorySession) recordHistoryActivity(session, 'session_started')
  if (restoredWindow || restoredState) {
    for (const tab of session.tabs.values()) {
      recordHistoryActivity(session, 'tab_opened', tab, {
        url: tab.state.url,
        title: tab.state.title
      })
    }
  }
  if (!session.tabs.size && createInitialTab) addTab(session)
  const activeTab = session.tabs.get(session.activeTabId) ?? [...session.tabs.values()][0]
  if (activeTab) {
    if (!session.activeTabId) session.activeTabId = activeTab.state.id
    if (!activeTab.state.url) {
      activeTab.state = { ...activeTab.state, title: 'Nueva pestaña', url: HOME_URL }
      persistSession(session)
    }
    const activeView = createView(session, activeTab)
    activeView.setVisible(true)
    const activeUrl = isHomeUrl(activeTab.state.url) ? HOME_URL : activeTab.state.url
    activeTab.restoringTimelineNavigation = true
    activeTab.restoringTimelineUrl = activeUrl
    clearTimelineNavigationSource(activeTab)
    void activeView.webContents.loadURL(activeUrl).catch((error: unknown) => {
      console.error('No se pudo restaurar la pestaña activa:', error)
      updateTab(session, activeTab, { loading: false })
    })
  }
  void restorePersistentYoutube(session).catch((error: unknown) =>
    console.error('No se pudo restaurar el video de YouTube persistente:', error)
  )
  attachBrowserShortcuts(window.webContents, () => session)

  const sendBrowserFullscreenState = (): void => {
    if (!window.isDestroyed()) {
      window.webContents.send('window:browser-fullscreen-changed', window.isFullScreen())
    }
  }
  window.on('enter-full-screen', sendBrowserFullscreenState)
  window.on('leave-full-screen', sendBrowserFullscreenState)

  window.on('resize', () => {
    for (const tab of session.tabs.values()) tab.view?.setBounds(session.viewport)
    session.persistentYoutubePlayer.view?.setBounds(session.viewport)
  })
  window.on('minimize', () => refreshPersistentYoutubePlayback(session))
  window.on('restore', () => refreshPersistentYoutubePlayback(session))
  const sendWindowState = (): void => {
    if (!window.isDestroyed()) {
      window.webContents.send('window:state-changed', window.isMaximized())
    }
  }
  window.on('maximize', sendWindowState)
  window.on('unmaximize', sendWindowState)
  window.on('closed', () => {
    persistSession(session)
    sessions.delete(windowId)
    disposePersistentYoutubeView(session)
    for (const tab of session.tabs.values()) {
      if (tab.view && !tab.view.webContents.isDestroyed()) tab.view.webContents.close()
    }
  })
  window.on('ready-to-show', () => {
    if (!window.isDestroyed()) window.show()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  void synchronizeTabGroups(session)
  return window
}

function createRestoredWindows(state?: PersistedBrowserState): void {
  persistedWindows.clear()
  const windows = state?.windows ?? []
  if (windows.length === 0) {
    createWindow(state)
    return
  }
  for (const windowState of windows) {
    persistedWindows.set(windowState.id, windowState)
    createWindow(state, windowState, false)
  }
}

ipcMain.on('browser:cinematic-lighting', handleCinematicLightingMessage)

ipcMain.handle('browser:get-tabs', (event) => {
  return getOrganization(getSession(event.sender.id))
})

ipcMain.handle('browser:get-auth-user', (event): ElectronAuthUser | null => {
  getSession(event.sender.id)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  return electronAuthService.getUser()
})

ipcMain.handle(
  'browser:get-suggestions',
  async (event, query: unknown, limit: unknown): Promise<BrowserSearchSuggestion[]> => {
    getSession(event.sender.id)
    if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
    if (typeof query !== 'string' || query.length > 120) {
      throw new Error('La búsqueda rápida no es válida.')
    }
    const normalizedLimit =
      typeof limit === 'number' && Number.isInteger(limit) ? Math.max(1, Math.min(limit, 20)) : 8
    return electronAuthService.getSearchSuggestions(query.trim(), normalizedLimit)
  }
)

ipcMain.handle('browser:get-workspaces', async (event): Promise<BrowserWorkspace[]> => {
  getSession(event.sender.id)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  return electronAuthService.getWorkspaces()
})

ipcMain.handle(
  'browser:create-workspace',
  async (event, value: unknown): Promise<BrowserWorkspace> => {
    getSession(event.sender.id)
    if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
    return electronAuthService.createWorkspace(validateWorkspaceInput(value))
  }
)

ipcMain.handle(
  'browser:update-workspace',
  async (event, id: unknown, value: unknown): Promise<BrowserWorkspace> => {
    getSession(event.sender.id)
    if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
    if (typeof id !== 'string' || !uuidPattern.test(id)) {
      throw new Error('El identificador del espacio no es válido.')
    }
    return electronAuthService.updateWorkspace(id, validateWorkspaceInput(value))
  }
)

ipcMain.handle('browser:delete-workspace', async (event, id: unknown): Promise<void> => {
  const session = getSession(event.sender.id)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw new Error('El identificador del espacio no es válido.')
  }
  if (session.workspaceId === id) {
    throw new Error('Cambia a otro espacio antes de eliminar este.')
  }
  await electronAuthService.deleteWorkspace(id)
})

ipcMain.handle(
  'browser:switch-workspace',
  async (
    event,
    id: unknown,
    snapshotValue: unknown
  ): Promise<BrowserOrganization> => {
    const owner = getSession(event.sender.id)
    if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
    if (typeof id !== 'string' || !uuidPattern.test(id)) {
      throw new Error('El identificador del espacio no es válido.')
    }
    const workspaces = await electronAuthService.getWorkspaces()
    if (!workspaces.some((workspace) => workspace.id === id)) {
      throw new Error('El espacio no pertenece a la cuenta actual.')
    }
    if (owner.workspaceId === id) return getOrganization(owner)
    const snapshot =
      validateWorkspaceSnapshot(snapshotValue) ??
      (await electronAuthService.getWorkspaceSnapshot(id)) ??
      undefined
    persistedWindows.delete(owner.restoreId)
    owner.restoreId = randomUUID()
    owner.workspaceId = id
    owner.groups = []
    owner.savedGroups = []
    for (const tabId of [...owner.tabs.keys()]) {
      await closeTabRecord(owner, tabId, false)
    }
    if (snapshot) {
      const tabIds = new Set(snapshot.tabs.map((tab) => tab.id))
      owner.groups = snapshot.groups
        .filter((group) => snapshot.tabs.some((tab) => tab.groupId === group.id))
        .map((group) => ({ ...group, tabIds: snapshot.tabs.filter((tab) => tab.groupId === group.id).map((tab) => tab.id) }))
      for (const tab of snapshot.tabs) {
        owner.tabs.set(tab.id, { state: { ...tab }, restoringTimelineNavigation: true })
      }
      owner.activeTabId = tabIds.has(snapshot.activeTabId)
        ? snapshot.activeTabId
        : snapshot.tabs[0]?.id ?? ''
      for (const tab of owner.tabs.values()) {
        recordHistoryActivity(owner, 'tab_opened', tab, { url: tab.state.url, title: tab.state.title })
      }
    }
    if (owner.tabs.size === 0) addTab(owner, false)
    const activeTab = owner.tabs.get(owner.activeTabId) ?? [...owner.tabs.values()][0]
    if (activeTab) {
      owner.activeTabId = activeTab.state.id
      const view = createView(owner, activeTab)
      view.setVisible(true)
      void view.webContents.loadURL(activeTab.state.url || HOME_URL).catch((error: unknown) => {
        console.error('No se pudo restaurar el espacio seleccionado:', error)
        updateTab(owner, activeTab, { loading: false })
      })
    }
    persistSession(owner)
    sendGroupsUpdated(owner)
    sendOrganizationUpdated(owner)
    void synchronizeTabGroups(owner)
    return getOrganization(owner)
  }
)

function validateWorkspaceInput(value: unknown): BrowserWorkspaceInput {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.trim().length > 100 ||
    !('color' in value) ||
    typeof value.color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(value.color) ||
    !('themeId' in value) ||
    typeof value.themeId !== 'string' ||
    !value.themeId.trim() ||
    value.themeId.trim().length > 64
  ) {
    throw new Error('Los datos del espacio no son válidos.')
  }
  return { name: value.name.trim(), color: value.color.toUpperCase(), themeId: value.themeId.trim() }
}

function validateWorkspaceSnapshot(value: unknown): BrowserWorkspaceSnapshot | undefined {
  if (value === undefined || value === null) return undefined
  if (
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !('tabs' in value) ||
    !Array.isArray(value.tabs) ||
    value.tabs.length > 1000 ||
    !('groups' in value) ||
    !Array.isArray(value.groups) ||
    value.groups.length > 200 ||
    !('activeTabId' in value) ||
    typeof value.activeTabId !== 'string'
  ) {
    throw new Error('Los datos guardados del espacio no son válidos.')
  }
  const tabs: BrowserTab[] = value.tabs.map((tab) => {
    if (
      typeof tab !== 'object' ||
      tab === null ||
      !('id' in tab) ||
      typeof tab.id !== 'string' ||
      !uuidPattern.test(tab.id) ||
      !('title' in tab) ||
      typeof tab.title !== 'string' ||
      !('url' in tab) ||
      typeof tab.url !== 'string' ||
      !('favicon' in tab) ||
      typeof tab.favicon !== 'string'
    ) {
      throw new Error('Una pestaña guardada en el espacio no es válida.')
    }
    return {
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favicon: tab.favicon,
      loading: false,
      canGoBack: false,
      canGoForward: false,
      audioPlaying: false,
      audioMuted: 'audioMuted' in tab && tab.audioMuted === true,
      ...('groupId' in tab && typeof tab.groupId === 'string' ? { groupId: tab.groupId } : {})
    }
  })
  const tabIds = new Set(tabs.map((tab) => tab.id))
  const groups: TabGroup[] = value.groups.map((group) => {
    if (
      typeof group !== 'object' ||
      group === null ||
      !('id' in group) ||
      typeof group.id !== 'string' ||
      !uuidPattern.test(group.id) ||
      !('title' in group) ||
      typeof group.title !== 'string' ||
      !group.title.trim() ||
      !('color' in group) ||
      typeof group.color !== 'string' ||
      !groupColors.includes(group.color as TabGroupColor) ||
      !('collapsed' in group) ||
      typeof group.collapsed !== 'boolean'
    ) {
      throw new Error('Un grupo guardado en el espacio no es válido.')
    }
    return {
      id: group.id,
      title: group.title,
      color: group.color as TabGroupColor,
      collapsed: group.collapsed,
      tabIds: tabs.filter((tab) => tab.groupId === group.id && tabIds.has(tab.id)).map((tab) => tab.id)
    }
  })
  if (tabs.some((tab) => tab.groupId && !groups.some((group) => group.id === tab.groupId))) {
    throw new Error('Una pestaña guardada hace referencia a un grupo inexistente.')
  }
  return { tabs, groups, activeTabId: value.activeTabId }
}

ipcMain.handle('browser-update:get-state', (event): BrowserUpdateState => {
  getSession(event.sender.id)
  return getAutoUpdaterService().getState()
})

ipcMain.handle('browser-update:check', (event) => {
  getSession(event.sender.id)
  return getAutoUpdaterService().checkForUpdates()
})

ipcMain.handle('browser-update:install', async (event): Promise<void> => {
  const owner = getSession(event.sender.id)
  const hasActiveDownloads = (): boolean =>
    [...sessions.values()].some((browserSession) =>
      browserSession.downloads.some((download) => download.status === 'progressing')
    )
  if (hasActiveDownloads()) {
    throw new Error('Termina o cancela las descargas abiertas antes de reiniciar para actualizar.')
  }

  const confirmation = await dialog.showMessageBox(owner.window, {
    type: 'warning',
    title: 'Instalar actualización',
    message: 'El navegador se cerrará y se reiniciará para instalar la actualización.',
    buttons: ['Ahora no', 'Reiniciar e instalar'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })
  if (confirmation.response === 1) {
    if (hasActiveDownloads()) {
      throw new Error(
        'Se inició una descarga mientras el diálogo estaba abierto; inténtalo después.'
      )
    }
    getAutoUpdaterService().installUpdate()
  } else {
    getAutoUpdaterService().installationCancelled()
  }
})

ipcMain.handle('browser-history:migrate-legacy', (event, items: BrowserHistoryItem[]) => {
  getSession(event.sender.id)
  if (!Array.isArray(items) || items.length > 20_000) {
    throw new Error('Los datos del historial anterior no son válidos.')
  }
  const importedCount = getBrowserHistoryStore().importLegacy(items)
  if (importedCount > 0) broadcastHistoryUpdated()
  return importedCount
})

ipcMain.handle('browser-history:import', (event, items: BrowserHistoryItem[]) => {
  getSession(event.sender.id)
  if (!Array.isArray(items) || items.length > 20_000) {
    throw new Error('Los datos de historial importados no son válidos.')
  }
  const importedCount = getBrowserHistoryStore().importVisits(items)
  if (importedCount > 0) broadcastHistoryUpdated()
  return importedCount
})

ipcMain.handle('home:set-bookmarks', (event, bookmarks: BrowserHomeShortcut[]): void => {
  const browserSession = getSession(event.sender.id)
  if (
    !Array.isArray(bookmarks) ||
    bookmarks.length > 20_000 ||
    bookmarks.some(
      (bookmark) =>
        !bookmark ||
        typeof bookmark.title !== 'string' ||
        bookmark.title.length > 2000 ||
        typeof bookmark.url !== 'string' ||
        !isHttpUrl(bookmark.url)
    )
  ) {
    throw new Error('Los accesos directos de la página principal no son válidos.')
  }
  browserSession.homeBookmarks = bookmarks.map(({ title, url }) => ({ title, url }))
  broadcastHomeBookmarks(browserSession)
})

ipcMain.handle('home:set-background', (event, background: BrowserHomeBackground): void => {
  if (!isHomeBackground(background)) {
    throw new Error('El fondo de la página principal no es válido.')
  }
  getSession(event.sender.id)
  broadcastHomeBackground(background)
})

ipcMain.handle('browser:get-downloads', (event) => getSession(event.sender.id).downloads)

ipcMain.handle(
  'history:get-list-page',
  async (event, query: BrowserHistoryQuery, deviceIds: string[]) => {
    getHistoryOwner(event.sender)
    if (
      !query ||
      typeof query.query !== 'string' ||
      query.query.length > 200 ||
      !Number.isSafeInteger(query.offset) ||
      query.offset < 0 ||
      !Number.isSafeInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > 100 ||
      !Array.isArray(deviceIds) ||
      deviceIds.length > 2 ||
      deviceIds.some(
        (id) =>
          typeof id !== 'string' ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
      ) ||
      new Set(deviceIds).size !== deviceIds.length
    ) {
      throw new Error('La consulta del historial por dispositivo no es válida.')
    }

    const localDeviceId = getBrowserHistoryStore().getInstallationId()
    const localDevicePlatform = getHistoryDeviceInfo(localDeviceId).platform
    const selectedDeviceIds = deviceIds.length ? deviceIds : [localDeviceId]
    const authService = electronAuthService
    const syncErrors: string[] = []
    const visits: BrowserHistoryVisit[] = []
    const deviceStatuses: BrowserHistoryDeviceStatus[] = []
    const normalizedQuery = query.query.trim().toLocaleLowerCase()
    const localOnly = selectedDeviceIds.length === 1 && selectedDeviceIds[0] === localDeviceId
    const localDeviceSelected = selectedDeviceIds.includes(localDeviceId)
    if (localDeviceSelected) {
      for (const browserSession of sessions.values()) {
        for (const tab of browserSession.tabs.values()) {
          const contents = tab.view?.webContents
          if (!contents || contents.isDestroyed() || contents.isLoading()) continue
          recordLocalHistoryVisit(tab, contents.getURL(), false)
        }
      }
    }
    if (localDeviceSelected && !localOnly) {
      const localVisits: BrowserHistoryVisit[] = []
      const requiredCount = Math.min(
        Number.MAX_SAFE_INTEGER,
        query.offset + query.limit + 1
      )
      let localOffset = 0
      let localHasMore = true
      while (localVisits.length < requiredCount && localHasMore) {
        const page = getBrowserHistoryStore().getPage(
          query.query,
          localOffset,
          Math.min(100, requiredCount - localVisits.length)
        )
        localVisits.push(
          ...page.visits.map((visit) => ({
            ...visit,
            deviceId: localDeviceId,
            deviceName: 'Este dispositivo',
            devicePlatform: localDevicePlatform,
            canDelete: true
          }))
        )
        localOffset += page.visits.length
        localHasMore = page.hasMore
      }
      visits.push(...localVisits)
    }
    const localPage = localOnly
      ? getBrowserHistoryStore().getPage(query.query, query.offset, query.limit)
      : undefined
    if (localPage) {
      return {
        visits: localPage.visits.map((visit) => ({
          ...visit,
          deviceId: localDeviceId,
          deviceName: 'Este dispositivo',
          devicePlatform: localDevicePlatform,
          canDelete: true
        })),
        hasMore: localPage.hasMore,
        checkedAt: Date.now(),
        deviceStatuses
      }
    }
    const mapRemoteEvents = (
      deviceId: string,
      deviceName: string,
      devicePlatform: BrowserDevicePlatform,
      events: RemoteHistoryEvent[]
    ): BrowserHistoryVisit[] =>
      events.flatMap((activity): BrowserHistoryVisit[] => {
        if (activity.type !== 'navigation' || !activity.url || !isHttpUrl(activity.url)) return []
        const url = new URL(activity.url)
        const domain = url.hostname.toLowerCase()
        const title = activity.title?.trim() || activity.url
        if (
          normalizedQuery &&
          !`${title}\n${activity.url}\n${domain}`.toLocaleLowerCase().includes(normalizedQuery)
        ) {
          return []
        }
        const occurredAt = Date.parse(activity.occurredAt)
        if (!Number.isFinite(occurredAt)) return []
        return [
          {
            id: `${deviceId}:${activity.id}`,
            title,
            url: activity.url,
            domain,
            faviconUrl: null,
            faviconFallbackUrl: new URL('/favicon.ico', activity.url).href,
            visitedAt: occurredAt,
            tabId: activity.tabId,
            sessionId: activity.sessionId,
            deviceId,
            deviceName,
            devicePlatform,
            canDelete: false
          }
        ]
      })

    let remoteDevices: Awaited<ReturnType<ElectronAuthService['getHistoryDevices']>> = null
    if (!authService) {
      syncErrors.push('Inicia sesión para cargar el historial directamente desde el servidor.')
    } else if (selectedDeviceIds.some((id) => id !== localDeviceId)) {
      try {
        remoteDevices = await authService.getHistoryDevices()
        if (!remoteDevices) syncErrors.push('No se pudieron cargar los dispositivos de tu cuenta.')
      } catch (cause) {
        syncErrors.push(
          cause instanceof Error ? cause.message : 'No se pudieron cargar los dispositivos de tu cuenta.'
        )
      }
    }

    if (authService) {
      for (const id of selectedDeviceIds) {
        if (id === localDeviceId) continue
        const device = remoteDevices?.find((item) => item.id === id)
        if (!device) {
          if (remoteDevices) syncErrors.push('Uno de los dispositivos seleccionados ya no está disponible.')
          continue
        }
        const deviceName = device.name
        try {
          const events = await authService.getHistoryTimeline(id)
          if (!events) {
            syncErrors.push(`No se pudo cargar el historial de ${deviceName}.`)
            continue
          }
          const deviceVisits = mapRemoteEvents(id, deviceName, device.platform, events)
          const navigationEvents = events.filter((activity) => activity.type === 'navigation')
          const eventTypes = events.reduce<Record<string, number>>((counts, activity) => {
            counts[activity.type] = (counts[activity.type] ?? 0) + 1
            return counts
          }, {})
          deviceStatuses.push({
            deviceId: id,
            deviceName,
            eventCount: events.length,
            eventTypes,
            navigationEventCount: navigationEvents.length,
            navigationCount: navigationEvents.filter(
              (activity) =>
                !!activity.url &&
                isHttpUrl(activity.url) &&
                Number.isFinite(Date.parse(activity.occurredAt))
            ).length,
            matchingVisitCount: deviceVisits.length
          })
          visits.push(...deviceVisits)
        } catch (cause) {
          syncErrors.push(
            cause instanceof Error ? cause.message : `No se pudo cargar el historial de ${deviceName}.`
          )
        }
      }
    }

    visits.sort((left, right) => right.visitedAt - left.visitedAt || right.id.localeCompare(left.id))
    const end = query.offset + query.limit
    if (browserHistorySyncError) syncErrors.push(browserHistorySyncError)
    const navigationSyncStatus = selectedDeviceIds.includes(localDeviceId)
      ? {
            state: browserHistoryNavigationSync.state,
            occurredAt: browserHistoryNavigationSync.occurredAt,
            url: browserHistoryNavigationSync.url,
            ...(browserHistoryNavigationSync.message
              ? { message: browserHistoryNavigationSync.message }
              : {})
          }
      : undefined
    return {
      visits: visits.slice(query.offset, end),
      hasMore: visits.length > end,
      checkedAt: Date.now(),
      deviceStatuses,
      ...(navigationSyncStatus ? { navigationSyncStatus } : {}),
      ...(syncErrors.length ? { syncError: [...new Set(syncErrors)].join(' ') } : {})
    }
  }
)

ipcMain.handle('history:get-timeline', async (event, deviceId?: string) => {
  getHistoryOwner(event.sender)
  if (deviceId !== undefined && (typeof deviceId !== 'string' || deviceId.length > 64)) {
    throw new Error('El dispositivo del historial no es válido.')
  }
  const store = getBrowserHistoryStore()
  const local = store.getTimelineSettings()
  const result: {
    deviceId: string
    localDeviceId: string
    localDevicePlatform: BrowserDevicePlatform
    events: BrowserActivityEvent[]
    devices: BrowserDevice[]
    interactionTrackingEnabled: boolean
    syncError?: string
  } = {
    deviceId: deviceId ?? local.deviceId,
    localDeviceId: local.deviceId,
    localDevicePlatform: getHistoryDeviceInfo(local.deviceId).platform,
    events: [],
    devices: [],
    interactionTrackingEnabled: local.interactionTrackingEnabled
  }
  if (browserHistorySyncError) result.syncError = browserHistorySyncError
  if (!electronAuthService) {
    result.syncError = 'No se pudo conectar con el servidor para cargar la línea de tiempo.'
    return result
  }
  try {
    const remoteDevices = await electronAuthService.getHistoryDevices()
    if (!remoteDevices) {
      result.syncError = electronAuthService.getUser()
        ? 'El servidor no pudo cargar los dispositivos de la línea de tiempo.'
        : 'Inicia sesión para cargar la línea de tiempo desde el servidor.'
      return result
    }
    result.devices = remoteDevices.map((device) => ({
      id: device.id,
      name: device.name,
      lastSeenAt: Date.parse(device.lastSeenAt) || 0,
      platform: device.platform
    }))
    const selectedDeviceId = deviceId ?? local.deviceId
    result.deviceId = selectedDeviceId
    const remoteEvents = await electronAuthService.getHistoryTimeline(selectedDeviceId)
    if (!remoteEvents) {
      result.syncError = 'El servidor no devolvió la línea de tiempo.'
      return result
    }
    result.events = deduplicateTimelineNavigationEvents(remoteEvents)
      .flatMap((remoteEvent) => {
        const type = remoteEvent.type as BrowserActivityType
        const occurredAt = Date.parse(remoteEvent.occurredAt)
        if (!isBrowserActivityType(type) || !Number.isFinite(occurredAt)) return []
        return [
          {
            ...remoteEvent,
            type,
            interactionType: isBrowserInteractionType(remoteEvent.interactionType)
              ? remoteEvent.interactionType
              : null,
            targetType: isBrowserTargetType(remoteEvent.targetType) ? remoteEvent.targetType : null,
            occurredAt
          }
        ]
      })
      .sort((a, b) => b.occurredAt - a.occurredAt)
  } catch (error) {
    result.syncError =
      error instanceof Error ? error.message : 'No se pudo sincronizar el historial de la cuenta.'
  }
  return result
})

ipcMain.handle('history:set-interaction-tracking', async (event, enabled: boolean) => {
  getHistoryOwner(event.sender)
  if (typeof enabled !== 'boolean') {
    throw new Error('La preferencia de registro de interacciones no es válida.')
  }
  const store = getBrowserHistoryStore()
  if (electronAuthService) {
    await electronAuthService.registerHistoryDevice(
      getHistoryDeviceInfo(store.getInstallationId()),
      enabled
    )
  }
  store.setInteractionTrackingEnabled(enabled)
  for (const browserSession of sessions.values()) {
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (contents && !contents.isDestroyed() && isHttpUrl(contents.getURL())) {
        installPageInteractionTracking(contents)
      }
    }
  }
  broadcastHistoryUpdated()
})

ipcMain.handle('history:delete-visits', (event, ids: string[]) => {
  getHistoryOwner(event.sender)
  if (
    !Array.isArray(ids) ||
    ids.length > 5000 ||
    ids.some((id) => typeof id !== 'string' || id.length > 64)
  ) {
    throw new Error('La selección del historial no es válida.')
  }
  getBrowserHistoryStore().deleteVisits(ids)
  broadcastHistoryUpdated()
})

ipcMain.handle('history:clear', async (event) => {
  getHistoryOwner(event.sender)
  await clearRemoteHistory(getBrowserHistoryStore())
})

ipcMain.handle(
  'history:open',
  async (event, url: string, disposition: 'current' | 'new'): Promise<void> => {
    const owner = getHistoryOwner(event.sender)
    if (typeof url !== 'string' || !isHttpUrl(url)) {
      throw new Error('La dirección del historial no es válida.')
    }
    if (disposition !== 'current' && disposition !== 'new') {
      throw new Error('El destino de navegación no es válido.')
    }
    const tab = [...owner.tabs.values()].find((item) => item.view?.webContents === event.sender)
    if (!tab) throw new Error('La pestaña del historial ya no está disponible.')
    if (disposition === 'current') {
      await navigate(owner, tab.state.id, url)
      return
    }
    const newTab = addTab(owner, false)
    await navigate(owner, newTab.id, url)
  }
)

ipcMain.handle('history:copy-url', (event, url: string) => {
  getHistoryOwner(event.sender)
  if (typeof url !== 'string' || !isHttpUrl(url)) {
    throw new Error('La dirección del historial no es válida.')
  }
  clipboard.writeText(url)
})

ipcMain.handle('history:copy-text', (event, text: string) => {
  getHistoryOwner(event.sender)
  if (typeof text !== 'string') throw new Error('El texto no es válido.')
  clipboard.writeText(text)
})

ipcMain.handle('browser-import:detect-sources', (event) => {
  getSession(event.sender.id)
  return getDetectedBrowserSources()
})

ipcMain.handle('browser-import:get-profiles', (event, browserId: BrowserSourceId) => {
  getSession(event.sender.id)
  if (!isBrowserSourceId(browserId)) throw new Error('El navegador solicitado no es compatible.')
  const installation = detectBrowserInstallations().find((browser) => browser.id === browserId)
  return installation ? detectBrowserProfiles(installation) : []
})

ipcMain.handle('browser-import:preview', async (event, request: BrowserImportRequest) => {
  getSession(event.sender.id)
  if (!isBrowserImportRequest(request)) throw new Error('La solicitud de importación no es válida.')
  return previewBrowserImport(request, {
    autofillAvailable: safeStorage.isEncryptionAvailable()
  })
})

ipcMain.handle('browser-import:import', async (event, request: BrowserImportRequest) => {
  getSession(event.sender.id)
  if (!isBrowserImportRequest(request)) throw new Error('La solicitud de importación no es válida.')
  const result = await importBrowserData(
    request,
    (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('browser-import:progress', progress)
      }
    },
    { autofillAvailable: safeStorage.isEncryptionAvailable() }
  )
  if (result.autofill.length) {
    try {
      result.autofillCount = persistImportedAutofill(result.autofill)
    } catch (error) {
      result.warnings.push(
        `Autocompletado: ${error instanceof Error ? error.message : 'No se pudo guardar de forma cifrada.'}`
      )
      result.importedCategories = result.importedCategories.filter(
        (category) => category !== 'autofill'
      )
    }
    result.autofill = []
  }
  applyImportedPreferences(result)
  applyImportedBookmarks(result)
  if (result.history.length) getBrowserHistoryStore().importVisits(result.history)
  return result
})

ipcMain.handle('extensions:get-all', (event) => {
  getSession(event.sender.id)
  return getExtensionManager().getState()
})

ipcMain.handle('extensions:get-icon', (event, id: string) => {
  getSession(event.sender.id)
  if (typeof id !== 'string') throw new Error('El identificador de extensión no es válido.')
  return getExtensionManager().getExtensionIcon(id)
})

ipcMain.handle('extensions:stage-web-store', async (event) => {
  const owner = getSession(event.sender.id)
  const tab = owner.tabs.get(owner.activeTabId)
  if (!tab?.state.url) throw new Error('No hay una página activa de Chrome Web Store.')
  return getExtensionManager().stageWebStoreExtension(tab.state.url, (progress) => {
    if (!event.sender.isDestroyed()) event.sender.send('extensions:install-progress', progress)
  })
})

ipcMain.handle('extensions:stage-local', async (event, kind: 'folder' | 'crx') => {
  const owner = getSession(event.sender.id)
  if (kind !== 'folder' && kind !== 'crx') {
    throw new Error('El tipo de instalación solicitado no es válido.')
  }
  return getExtensionManager().stageLocalExtension(kind, owner.window, (progress) => {
    if (!event.sender.isDestroyed()) event.sender.send('extensions:install-progress', progress)
  })
})

ipcMain.handle('extensions:confirm-install', async (event, token: string) => {
  getSession(event.sender.id)
  if (typeof token !== 'string' || token.length > 64) {
    throw new Error('El identificador de instalación no es válido.')
  }
  const installed = await getExtensionManager().confirmInstall(token)
  broadcastExtensionState()
  return installed
})

ipcMain.handle('extensions:cancel-install', async (event, token: string) => {
  getSession(event.sender.id)
  if (typeof token !== 'string' || token.length > 64) {
    throw new Error('El identificador de instalación no es válido.')
  }
  await getExtensionManager().cancelInstall(token)
})

ipcMain.handle('extensions:set-enabled', async (event, id: string, enabled: boolean) => {
  getSession(event.sender.id)
  if (typeof id !== 'string' || typeof enabled !== 'boolean') {
    throw new Error('La solicitud para cambiar la extensión no es válida.')
  }
  const extension = await getExtensionManager().setEnabled(id, enabled)
  broadcastExtensionState()
  return extension
})

ipcMain.handle('extensions:set-pinned', (event, id: string, pinned: boolean) => {
  getSession(event.sender.id)
  if (typeof id !== 'string' || typeof pinned !== 'boolean') {
    throw new Error('La solicitud para fijar la extensión no es válida.')
  }
  const extension = getExtensionManager().setPinned(id, pinned)
  broadcastExtensionState()
  return extension
})

ipcMain.handle('extensions:reorder-pinned', (event, ids: string[]) => {
  getSession(event.sender.id)
  if (!Array.isArray(ids) || ids.length > 200 || ids.some((id) => typeof id !== 'string')) {
    throw new Error('La lista de extensiones fijadas no es válida.')
  }
  getExtensionManager().reorderPinned(ids)
  broadcastExtensionState()
})

ipcMain.handle(
  'extensions:open-menu',
  async (event, currentUrl: string, anchor: BrowserBounds): Promise<void> => {
    const owner = getSession(event.sender.id)
    if (
      typeof currentUrl !== 'string' ||
      currentUrl.length > 8192 ||
      typeof anchor !== 'object' ||
      anchor === null
    ) {
      throw new Error('La solicitud para abrir el panel de extensiones no es válida.')
    }
    await getExtensionPopupManager().openExtensionsMenu(owner.window, currentUrl, anchor)
  }
)

ipcMain.handle('extensions:close-menu', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeExtensionMenu(owner.window)
})

ipcMain.handle(
  'browser:open-site-info-popover',
  async (event, tabId: string, anchor: BrowserBounds): Promise<void> => {
    const owner = getSession(event.sender.id)
    if (
      typeof tabId !== 'string' ||
      typeof anchor !== 'object' ||
      anchor === null ||
      ![anchor.x, anchor.y, anchor.width, anchor.height].every(Number.isFinite)
    ) {
      throw new Error('La solicitud para abrir la información del sitio no es válida.')
    }
    if (!owner.tabs.has(tabId)) throw new Error('La pestaña ya no existe.')
    await getExtensionPopupManager().openSiteInfoPopover(owner.window, tabId, anchor)
  }
)

ipcMain.handle('browser:close-site-info-popover', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeSiteInfoPopover(owner.window)
})

ipcMain.handle('extensions:open-manager', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeExtensionMenu(owner.window)
  owner.window.webContents.send('extensions:manage-open')
})

ipcMain.handle(
  'extensions:open-popup',
  async (event, id: string, anchor: BrowserBounds): Promise<void> => {
    const owner = getSession(event.sender.id)
    if (typeof id !== 'string' || typeof anchor !== 'object' || anchor === null) {
      throw new Error('La solicitud para abrir el popup no es válida.')
    }
    const url = await getExtensionManager().getExtensionPageUrl(id, 'popup')
    if (!url) throw new Error('Esta extensión no declara un popup válido.')
    const senderWindow = BrowserWindow.getAllWindows().find(
      (window) => window.webContents.id === event.sender.id
    )
    let parentAnchor = anchor
    if (
      senderWindow &&
      senderWindow !== owner.window &&
      senderWindow.getParentWindow() === owner.window
    ) {
      const parentBounds = owner.window.getBounds()
      const senderBounds = senderWindow.getBounds()
      parentAnchor = {
        ...anchor,
        x: senderBounds.x - parentBounds.x + anchor.x,
        y: senderBounds.y - parentBounds.y + anchor.y
      }
    }
    await getExtensionPopupManager().openPopup(owner.window, id, url, parentAnchor)
  }
)

ipcMain.handle('extensions:open-options', async (event, id: string): Promise<void> => {
  const owner = getSession(event.sender.id)
  if (typeof id !== 'string') throw new Error('El identificador de extensión no es válido.')
  const url = await getExtensionManager().getExtensionPageUrl(id, 'options')
  if (!url) throw new Error('Esta extensión no declara una página de opciones válida.')
  await getExtensionPopupManager().openOptionsPage(owner.window, id, url)
})

ipcMain.handle('extensions:uninstall', async (event, id: string) => {
  getSession(event.sender.id)
  if (typeof id !== 'string') throw new Error('El identificador de extensión no es válido.')
  await getExtensionManager().uninstall(id)
  broadcastExtensionState()
})

ipcMain.handle('browser:new-tab', (event) => {
  const session = getSession(event.sender.id)
  const tab = addTab(session)
  return { tab, activeTabId: session.activeTabId }
})

ipcMain.handle(
  'browser:reorder-tab',
  (event, tabId: string, beforeTabId: string | undefined, groupId: string | null) => {
    const owner = getSession(event.sender.id)
    if (typeof tabId !== 'string') throw new Error('El identificador de pestaña no es válido.')
    if (beforeTabId !== undefined && typeof beforeTabId !== 'string') {
      throw new Error('La posición de destino no es válida.')
    }
    if (groupId !== null && typeof groupId !== 'string') {
      throw new Error('El grupo de destino no es válido.')
    }
    return moveTabRecord(owner, tabId, groupId, beforeTabId)
  }
)

ipcMain.handle(
  'browser:transfer-tab',
  (
    event,
    tabId: string,
    beforeTabId: string | undefined,
    groupId: string | null
  ): BrowserOrganization => {
    const destination = getSession(event.sender.id)
    if (typeof tabId !== 'string') throw new Error('El identificador de pestaña no es válido.')
    if (beforeTabId !== undefined && typeof beforeTabId !== 'string') {
      throw new Error('La posición de destino no es válida.')
    }
    if (groupId !== null && typeof groupId !== 'string') {
      throw new Error('El grupo de destino no es válido.')
    }
    const source = [...sessions.values()].find((item) => item.tabs.has(tabId))
    if (!source) throw new Error('La pestaña ya no existe en ninguna ventana.')
    return transferTabRecord(source, destination, tabId, beforeTabId, groupId)
  }
)

ipcMain.handle(
  'browser:detach-tab',
  (event, tabId: string, screenX: number, screenY: number): void => {
    const source = getSession(event.sender.id)
    if (typeof tabId !== 'string' || !Number.isFinite(screenX) || !Number.isFinite(screenY)) {
      throw new Error('Los datos de separación de pestaña no son válidos.')
    }
    if (!source.tabs.has(tabId) || isOverBrowserTabStrip(screenX, screenY)) return

    const detachedWindow = createWindow(undefined, undefined, false)
    const display = screen.getDisplayNearestPoint({ x: screenX, y: screenY })
    const { x, y, width, height } = display.workArea
    detachedWindow.setPosition(
      Math.max(x, Math.min(Math.round(screenX - 400), x + width - 1180)),
      Math.max(y, Math.min(Math.round(screenY - 18), y + height - 780))
    )
    const destination = sessions.get(detachedWindow.webContents.id)
    if (!destination) {
      detachedWindow.close()
      throw new Error('No se pudo inicializar la ventana de destino.')
    }
    try {
      transferTabRecord(source, destination, tabId)
    } catch (error) {
      detachedWindow.close()
      throw error
    }
    detachedWindow.focus()
  }
)

ipcMain.handle('browser:activate-tab', (event, tabId: string): void => {
  const session = getSession(event.sender.id)
  const tab = session.tabs.get(tabId)
  if (!tab) return

  setActiveTab(session, tabId)
  updateSessionTabVisibility(session)
  refreshPersistentYoutubePlayback(session)
  broadcastHomeTabPlaybackActivity(session)
  persistSession(session)

  if (tab.view?.webContents.isDestroyed()) tab.view = undefined
  if (!tab.view && tab.state.url) {
    const view = createView(session, tab)
    view.setBounds(session.viewport)
    view.setVisible(true)
    tab.restoringTimelineNavigation = true
    tab.restoringTimelineUrl = tab.state.url
    void view.webContents.loadURL(tab.state.url).catch((error: unknown) => {
      console.error('No se pudo cargar la pestaña restaurada:', error)
      tab.restoringTimelineNavigation = false
      updateTab(session, tab, { loading: false })
    })
  } else {
    tab.view?.setBounds(session.viewport)
    tab.view?.setVisible(true)
  }
})

ipcMain.handle('browser:close-tab', async (event, tabId: string) => {
  const session = getSession(event.sender.id)
  if (!session.tabs.has(tabId)) return getOrganization(session)

  await closeTabRecord(session, tabId)

  if (session.tabs.size === 0) {
    addTab(session)
    sendGroupsUpdated(session)
    return getOrganization(session)
  }

  if (session.activeTabId === tabId) {
    const nextTab = [...session.tabs.values()].at(-1)!
    setActiveTab(session, nextTab.state.id)
    nextTab.view?.setVisible(true)
    nextTab.view?.setBounds(session.viewport)
  }
  refreshPersistentYoutubePlayback(session)
  broadcastHomeTabPlaybackActivity(session)
  sendGroupsUpdated(session)
  persistSession(session)
  return getOrganization(session)
})

ipcMain.handle('browser:close-other-tabs', async (event, tabId: string) => {
  const session = getSession(event.sender.id)
  if (!session.tabs.has(tabId)) throw new Error('La pestaña ya no existe.')
  for (const id of [...session.tabs.keys()]) {
    if (id !== tabId) await closeTabRecord(session, id)
  }
  setActiveTab(session, tabId)
  refreshPersistentYoutubePlayback(session)
  broadcastHomeTabPlaybackActivity(session)
  sendGroupsUpdated(session)
  persistSession(session)
  return getOrganization(session)
})

ipcMain.handle('browser:duplicate-tab', (event, tabId: string) => {
  const session = getSession(event.sender.id)
  const source = session.tabs.get(tabId)
  if (!source) throw new Error('La pestaña ya no existe.')
  const duplicate: TabRecord = {
    state: {
      ...source.state,
      id: randomUUID(),
      loading: false,
      canGoBack: false,
      canGoForward: false
    }
  }
  session.tabs.set(duplicate.state.id, duplicate)
  recordHistoryActivity(session, 'tab_opened', duplicate, {
    url: duplicate.state.url,
    title: duplicate.state.title
  })
  setActiveTab(session, duplicate.state.id, false)
  if (duplicate.state.groupId) {
    moveTabRecord(session, duplicate.state.id, duplicate.state.groupId)
  } else {
    persistSession(session)
  }
  refreshPersistentYoutubePlayback(session, duplicate.state.url)
  broadcastHomeTabPlaybackActivity(session, duplicate.state.url)
  if (duplicate.state.url) {
    void navigate(session, duplicate.state.id, duplicate.state.url).catch((error: unknown) =>
      console.error('No se pudo duplicar la navegación de la pestaña:', error)
    )
  }
  return getOrganization(session)
})

ipcMain.handle(
  'browser:create-tab-group',
  (event, tabId: string, title: string, color: TabGroupColor) => {
    const session = getSession(event.sender.id)
    if (!session.tabs.has(tabId)) throw new Error('La pestaña ya no existe.')
    if (!title.trim()) throw new Error('El nombre del grupo no puede estar vacío.')
    if (!groupColors.includes(color)) throw new Error('El color del grupo no es válido.')
    const group: TabGroup = {
      id: randomUUID(),
      title: title.trim(),
      color,
      collapsed: false,
      tabIds: []
    }
    session.groups.push(group)
    return moveTabRecord(session, tabId, group.id)
  }
)

ipcMain.handle(
  'browser:update-tab-group',
  (
    event,
    groupId: string,
    updates: { title?: string; color?: TabGroupColor; collapsed?: boolean }
  ) => {
    const session = getSession(event.sender.id)
    const group = session.groups.find((item) => item.id === groupId)
    if (!group) throw new Error('El grupo de pestañas ya no existe.')
    if (updates.title !== undefined) {
      if (!updates.title.trim()) throw new Error('El nombre del grupo no puede estar vacío.')
      group.title = updates.title.trim()
    }
    if (updates.color !== undefined) {
      if (!groupColors.includes(updates.color)) throw new Error('El color del grupo no es válido.')
      group.color = updates.color
    }
    if (updates.collapsed !== undefined) group.collapsed = updates.collapsed
    sendGroupsUpdated(session)
    persistSession(session)
    void synchronizeTabGroups(session)
    return getOrganization(session)
  }
)

ipcMain.handle('browser:remove-tab-group', (event, groupId: string) => {
  const session = getSession(event.sender.id)
  if (!session.groups.some((group) => group.id === groupId)) {
    throw new Error('El grupo de pestañas ya no existe.')
  }
  for (const tab of session.tabs.values()) {
    if (tab.state.groupId === groupId) {
      tab.state = { ...tab.state, groupId: undefined }
      sendTabState(session, tab)
    }
  }
  session.groups = session.groups.filter((group) => group.id !== groupId)
  sendGroupsUpdated(session)
  persistSession(session)
  void synchronizeTabGroups(session)
  return getOrganization(session)
})

ipcMain.handle(
  'browser:move-tab-to-group',
  (event, tabId: string, groupId: string | null, beforeTabId?: string) =>
    moveTabRecord(getSession(event.sender.id), tabId, groupId, beforeTabId)
)

ipcMain.handle(
  'browser:reorder-tab-group',
  (event, groupId: unknown, beforeTabId: unknown): BrowserOrganization => {
    if (typeof groupId !== 'string' || !groupId) {
      throw new Error('El grupo de pestañas no es válido.')
    }
    if (beforeTabId !== undefined && typeof beforeTabId !== 'string') {
      throw new Error('La pestaña de destino no es válida.')
    }
    return reorderTabGroupRecord(
      getSession(event.sender.id),
      groupId,
      beforeTabId
    )
  }
)

ipcMain.handle('browser:reorder-tab-groups', (event, groupIds: string[]) => {
  const session = getSession(event.sender.id)
  if (
    groupIds.length !== session.groups.length ||
    new Set(groupIds).size !== session.groups.length ||
    groupIds.some((id) => !session.groups.some((group) => group.id === id))
  ) {
    throw new Error('El nuevo orden de los grupos no es válido.')
  }
  const groups = new Map(session.groups.map((group) => [group.id, group]))
  session.groups = groupIds.map((id) => groups.get(id)!)
  sendGroupsUpdated(session)
  persistSession(session)
  void synchronizeTabGroups(session)
  return getOrganization(session)
})

function snapshotSavedTabGroup(session: WindowSession, group: TabGroup): SavedTabGroup {
  const tabs = [...session.tabs.values()].filter((tab) => tab.state.groupId === group.id)
  if (tabs.length === 0) throw new Error('El grupo no contiene pestañas para guardar.')
  return {
    id: group.id,
    title: group.title,
    color: group.color,
    collapsed: group.collapsed,
    sortOrder: Math.max(0, session.groups.findIndex((item) => item.id === group.id)),
    tabs: tabs.map((tab, sortOrder) => {
      const contents = tab.view?.webContents
      return {
        id: tab.state.id,
        url:
          contents && !contents.isDestroyed()
            ? contents.getURL() || tab.state.url
            : tab.state.url,
        title:
          contents && !contents.isDestroyed()
            ? contents.getTitle() || tab.state.title
            : tab.state.title,
        sortOrder
      }
    })
  }
}

async function closeTabGroupRecord(
  session: WindowSession,
  groupId: string,
  saveGroup: boolean
): Promise<BrowserOrganization> {
  const group = session.groups.find((item) => item.id === groupId)
  if (!group) throw new Error('El grupo de pestañas ya no existe.')
  if (saveGroup) {
    const savedGroup = snapshotSavedTabGroup(session, group)
    const savedGroupId = group.savedGroupId ?? group.id
    session.savedGroups = [
      ...session.savedGroups.filter((item) => item.id !== savedGroupId && item.id !== group.id),
      { ...savedGroup, id: savedGroupId }
    ]
  } else {
    session.savedGroups = session.savedGroups.filter(
      (item) => item.id !== group.id && item.id !== group.savedGroupId
    )
  }
  const closingIds = [...session.tabs.values()]
    .filter((tab) => tab.state.groupId === groupId)
    .map((tab) => tab.state.id)
  const activeTabWasClosed = closingIds.includes(session.activeTabId)
  for (const id of closingIds) await closeTabRecord(session, id, false)
  session.groups = session.groups.filter((item) => item.id !== groupId)
  if (session.tabs.size === 0) {
    addTab(session)
  } else if (activeTabWasClosed) {
    const nextTab = [...session.tabs.values()].at(-1)!
    setActiveTab(session, nextTab.state.id)
    nextTab.view?.setVisible(true)
    nextTab.view?.setBounds(session.viewport)
  }
  if (session.tabs.size > 0) {
    refreshPersistentYoutubePlayback(session)
    broadcastHomeTabPlaybackActivity(session)
  }
  sendGroupsUpdated(session)
  persistSession(session)
  await synchronizeTabGroups(session)
  broadcastSavedTabGroupsUpdated()
  return getOrganization(session)
}

ipcMain.handle('browser:close-tab-group', async (event, groupId: string) =>
  closeTabGroupRecord(getSession(event.sender.id), groupId, true)
)

ipcMain.handle('browser:delete-tab-group', async (event, groupId: string) =>
  closeTabGroupRecord(getSession(event.sender.id), groupId, false)
)

ipcMain.handle('browser:move-tab-group-to-window', async (event, groupId: string) => {
  const session = getSession(event.sender.id)
  if (typeof groupId !== 'string') throw new Error('El identificador del grupo no es válido.')
  await moveTabGroupToNewWindow(session, groupId)
})

ipcMain.handle(
  'browser:open-tab-group-menu',
  async (event, groupId: string, point: { x: number; y: number }): Promise<void> => {
    const owner = getSession(event.sender.id)
    if (
      typeof groupId !== 'string' ||
      typeof point !== 'object' ||
      point === null ||
      ![point.x, point.y].every(Number.isFinite)
    ) {
      throw new Error('La solicitud para abrir el menú del grupo no es válida.')
    }
    if (!owner.groups.some((group) => group.id === groupId)) {
      throw new Error('El grupo de pestañas ya no existe.')
    }
    await getExtensionPopupManager().openTabGroupMenu(owner.window, groupId, point)
  }
)

ipcMain.handle('browser:close-tab-group-menu', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeTabGroupMenu(owner.window)
})

ipcMain.handle('browser:resize-tab-group-menu', (event, height: unknown) => {
  const owner = getSession(event.sender.id)
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 0 || height > 10000) {
    throw new Error('El tamaño solicitado para el menú del grupo no es válido.')
  }
  getExtensionPopupManager().resizeTabGroupMenu(owner.window, height)
})

ipcMain.handle('browser:open-workspace-menu', async (event, anchor: unknown): Promise<void> => {
  const owner = getSession(event.sender.id)
  if (!isBrowserBounds(anchor)) {
    throw new Error('La posición del menú de espacios no es válida.')
  }
  await getExtensionPopupManager().openWorkspaceMenu(owner.window, anchor)
})

ipcMain.handle('browser:close-workspace-menu', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeWorkspaceMenu(owner.window)
})

ipcMain.handle('browser:resize-workspace-menu', (event, height: unknown) => {
  const owner = getSession(event.sender.id)
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 0 || height > 10000) {
    throw new Error('El tamaño solicitado para el menú de espacios no es válido.')
  }
  getExtensionPopupManager().resizeWorkspaceMenu(owner.window, height)
})

ipcMain.handle('browser:copy-text', (event, text: unknown) => {
  getSettingsOwner(event.sender)
  if (typeof text !== 'string' || text.length > 50000) {
    throw new Error('El texto para copiar no es válido.')
  }
  clipboard.writeText(text)
})

ipcMain.handle(
  'browser:open-tab-context-menu',
  async (event, tabId: string, point: { x: number; y: number }): Promise<void> => {
    const owner = getSession(event.sender.id)
    if (
      typeof tabId !== 'string' ||
      typeof point !== 'object' ||
      point === null ||
      ![point.x, point.y].every(Number.isFinite)
    ) {
      throw new Error('La solicitud para abrir el menú de pestaña no es válida.')
    }
    if (!owner.tabs.has(tabId)) throw new Error('La pestaña ya no existe.')
    await getExtensionPopupManager().openTabContextMenu(owner.window, tabId, point)
  }
)

ipcMain.handle('browser:close-tab-context-menu', (event) => {
  const owner = getSession(event.sender.id)
  getExtensionPopupManager().closeTabContextMenu(owner.window)
})

ipcMain.handle('browser:set-autoplay-mode', (event, mode: AutoplayMode) => {
  getSettingsOwner(event.sender)
  const result = applyAutoplayMode(mode)
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('browser:autoplay-mode-updated', result)
    }
  }
  return result
})

ipcMain.handle('browser:get-autoplay-mode', (event): AutoplayMode => {
  getSettingsOwner(event.sender)
  return currentAutoplayMode
})

ipcMain.handle('browser:get-adblock-status', (event): AdBlockStatus => {
  try {
    getSettingsOwner(event.sender)
    return adBlockerManager?.getStatus() ?? { state: 'loading' }
  } catch (cause) {
    throw withMainStack(cause)
  }
})

ipcMain.handle('browser:get-adblock-settings', (event): AdBlockSettings => {
  try {
    getSettingsOwner(event.sender)
    return { ...currentAdBlockSettings }
  } catch (cause) {
    throw withMainStack(cause)
  }
})

ipcMain.handle(
  'browser:set-adblock-settings',
  (event, settings: AdBlockSettings): { settings: AdBlockSettings; reloadedTabCount: number } => {
    try {
      getSettingsOwner(event.sender)
      if (!isAdBlockSettings(settings)) {
        throw new Error('La configuración de protección contra anuncios no es válida.')
      }

      const changed =
        currentAdBlockSettings.network !== settings.network ||
        currentAdBlockSettings.cosmetic !== settings.cosmetic ||
        currentAdBlockSettings.advanced !== settings.advanced
      currentAdBlockSettings = { ...settings }
      adBlockerManager?.setSettings(currentAdBlockSettings)

      let reloadedTabCount = 0
      if (changed) {
        for (const browserSession of sessions.values()) {
          for (const tab of browserSession.tabs.values()) {
            if (
              tab.view &&
              !tab.view.webContents.isDestroyed() &&
              isHttpUrl(tab.view.webContents.getURL())
            ) {
              markManualPageReload(tab)
              tab.view.webContents.reload()
              reloadedTabCount += 1
            }
          }
          persistSession(browserSession)
          if (!browserSession.window.isDestroyed()) {
            browserSession.window.webContents.send('browser:settings-updated')
          }
        }
      }

      return { settings: currentAdBlockSettings, reloadedTabCount }
    } catch (cause) {
      throw withMainStack(cause)
    }
  }
)

ipcMain.handle('browser:navigate', (event, tabId: string, input: string) => {
  return navigate(getSession(event.sender.id), tabId, input)
})

ipcMain.handle('browser:get-search-settings', (event): BrowserSearchSettings => {
  const session = getSettingsOwner(event.sender)
  return getSearchSettings(session.searchEngines, session.defaultSearchEngineId)
})

ipcMain.handle('browser:get-home-url', (event): string => getSettingsOwner(event.sender).homeUrl)

ipcMain.handle('browser:get-appearance-settings', (event): BrowserAppearanceSettings => {
  getSettingsOwner(event.sender)
  return { ...currentAppearanceSettings }
})

ipcMain.handle(
  'browser:set-appearance-settings',
  (event, settings: BrowserAppearanceSettings): BrowserAppearanceSettings => {
    getSettingsOwner(event.sender)
    if (!isAppearanceSettings(settings)) {
      throw new Error('Las preferencias de apariencia no son válidas.')
    }
    currentAppearanceSettings = { ...settings }
    persistBrowserState()
    for (const browserSession of sessions.values()) {
      if (!browserSession.window.isDestroyed()) {
        browserSession.window.webContents.send(
          'browser:appearance-settings-updated',
          currentAppearanceSettings
        )
      }
      for (const tab of browserSession.tabs.values()) {
        const contents = tab.view?.webContents
        if (
          contents &&
          !contents.isDestroyed() &&
          isSettingsUrl(contents.getURL())
        ) {
          contents.send('browser:appearance-settings-updated', currentAppearanceSettings)
        }
      }
    }
    return { ...currentAppearanceSettings }
  }
)

function registerYouTubeReferrer(): void {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://youtube.com/*',
        'https://*.youtube.com/*',
        'https://youtube-nocookie.com/*',
        'https://*.youtube-nocookie.com/*'
      ]
    },
    (details, callback) => {
      const owner =
        typeof details.webContentsId === 'number'
          ? viewOwners.get(details.webContentsId)
          : undefined
      const homeTab = owner
        ? [...owner.tabs.values()].find((tab) => {
            const contents = tab.view?.webContents
            return (
              contents !== undefined &&
              contents.id === details.webContentsId &&
              !contents.isDestroyed() &&
              isHomeUrl(contents.getURL())
            )
          })
        : undefined
      const persistentPlayerContents = owner?.persistentYoutubePlayer.webContents
      const isPersistentPlayerRequest =
        typeof details.webContentsId === 'number' &&
        persistentPlayerContents?.id === details.webContentsId &&
        !persistentPlayerContents.isDestroyed() &&
        isPersistentYoutubePlayerUrl(persistentPlayerContents.getURL())

      if (!homeTab && !isPersistentPlayerRequest) {
        callback({ requestHeaders: details.requestHeaders })
        return
      }

      const requestHeaders = { ...details.requestHeaders }
      for (const headerName of Object.keys(requestHeaders)) {
        if (headerName.toLowerCase() === 'referer') delete requestHeaders[headerName]
      }
      requestHeaders.Referer = YOUTUBE_APP_REFERRER
      callback({ requestHeaders })
    }
  )
}

ipcMain.handle('home:navigate', async (event, input: string): Promise<void> => {
  const { owner, tab } = getHomeOwner(event.sender)
  if (typeof input !== 'string' || input.length > 4096) {
    throw new Error('La dirección o búsqueda no es válida.')
  }
  await navigate(owner, tab.state.id, input)
})

function getLocalSavedTabGroups(): SavedTabGroup[] {
  return [...sessions.values()].flatMap((browserSession) => browserSession.savedGroups)
}

async function loadSavedTabGroups(): Promise<SavedTabGroup[]> {
  const localGroups = getLocalSavedTabGroups()
  const remoteGroups = electronAuthService
    ? await electronAuthService.getSavedTabGroups()
    : null
  const merged = new Map((remoteGroups ?? []).map((group) => [group.id, group]))
  for (const group of localGroups) merged.set(group.id, group)
  const activeGroupIds = new Set(
    [...sessions.values()].flatMap((browserSession) =>
      browserSession.groups.map((group) => group.id)
    )
  )
  return [...merged.values()]
    .filter((group) => !activeGroupIds.has(group.id))
    .sort((left, right) => left.sortOrder - right.sortOrder || left.title.localeCompare(right.title))
}

async function restoreSavedTabGroup(
  session: WindowSession,
  savedGroup: SavedTabGroup
): Promise<void> {
  const tabs = [...savedGroup.tabs].sort((left, right) => left.sortOrder - right.sortOrder)
  if (tabs.length === 0) throw new Error('El grupo guardado no contiene pestañas.')
  const activeSession = [...sessions.values()].find((browserSession) =>
    browserSession.groups.some(
      (group) => group.id === savedGroup.id || group.savedGroupId === savedGroup.id
    )
  )
  if (activeSession) {
    const activeGroup = activeSession.groups.find(
      (group) => group.id === savedGroup.id || group.savedGroupId === savedGroup.id
    )
    const activeTab = [...activeSession.tabs.values()].find(
      (tab) => tab.state.groupId === activeGroup?.id
    )
    if (activeTab) {
      setActiveTab(activeSession, activeTab.state.id)
      activeSession.window.focus()
      return
    }
  }

  if (tabs.some((tab) => session.tabs.has(tab.id))) {
    throw new Error('Una pestaña del grupo guardado ya está abierta en esta ventana.')
  }

  const activeGroupId = randomUUID()
  const group: TabGroup = {
    id: activeGroupId,
    savedGroupId: savedGroup.id,
    title: savedGroup.title,
    color: savedGroup.color,
    collapsed: savedGroup.collapsed,
    tabIds: []
  }
  session.groups.splice(Math.min(savedGroup.sortOrder, session.groups.length), 0, group)
  for (const savedTab of tabs) {
    const tab = addTab(session, false, {
      id: randomUUID(),
      title: savedTab.title,
      url: savedTab.url,
      groupId: activeGroupId
    })
    void navigate(session, tab.id, savedTab.url).catch((error: unknown) => {
      console.error('No se pudo restaurar una pestaña del grupo guardado:', error)
    })
  }
  const activeTab = [...session.tabs.values()].find((tab) => tab.state.groupId === activeGroupId)
  if (!activeTab) throw new Error('No se pudieron crear las pestañas del grupo guardado.')
  setActiveTab(session, activeTab.state.id, false)
  updateSessionTabVisibility(session)
  sendGroupsUpdated(session)
  persistSession(session)
  await synchronizeTabGroups(session)
  broadcastSavedTabGroupsUpdated()
}

async function openSavedTabGroup(owner: WindowSession, groupIdValue: unknown): Promise<void> {
  if (typeof groupIdValue !== 'string' || !groupIdValue || groupIdValue.length > 36) {
    throw new Error('El identificador del grupo guardado no es válido.')
  }
  const localGroup = getLocalSavedTabGroups().find((group) => group.id === groupIdValue)
  const remoteGroups = localGroup || !electronAuthService
    ? null
    : await electronAuthService.getSavedTabGroups()
  const savedGroup = localGroup ?? remoteGroups?.find((group) => group.id === groupIdValue)
  if (!savedGroup) throw new Error('El grupo guardado ya no existe.')
  await restoreSavedTabGroup(owner, savedGroup)
}

async function deleteSavedTabGroup(groupIdValue: unknown): Promise<void> {
  if (typeof groupIdValue !== 'string' || !groupIdValue || groupIdValue.length > 36) {
    throw new Error('El identificador del grupo guardado no es válido.')
  }
  const localGroup = getLocalSavedTabGroups().some((group) => group.id === groupIdValue)
  if (electronAuthService) {
    const remoteGroups = await electronAuthService.getSavedTabGroups()
    if (remoteGroups?.some((group) => group.id === groupIdValue)) {
      const deleted = await electronAuthService.deleteSavedTabGroup(groupIdValue)
      if (!deleted) throw new Error('No se pudo eliminar el grupo guardado del servidor.')
    } else if (!localGroup) {
      throw new Error('El grupo guardado ya no existe.')
    }
  } else if (!localGroup) {
    throw new Error('El grupo guardado ya no existe.')
  }
  for (const browserSession of sessions.values()) {
    const previousSavedCount = browserSession.savedGroups.length
    browserSession.savedGroups = browserSession.savedGroups.filter(
      (group) => group.id !== groupIdValue
    )
    if (browserSession.savedGroups.length !== previousSavedCount) {
      persistSession(browserSession)
      void synchronizeTabGroups(browserSession)
    }
  }
  broadcastSavedTabGroupsUpdated()
}

ipcMain.handle('browser:get-saved-tab-groups', (event) => {
  getSession(event.sender.id)
  return loadSavedTabGroups()
})

ipcMain.handle('browser:get-saved-groups-bar-display', (event): SavedTabGroupsBarDisplay => {
  getSettingsOwner(event.sender)
  return currentSavedTabGroupsBarDisplay
})

ipcMain.handle('browser:set-saved-groups-bar-display', (event, display: unknown): void => {
  const owner = getSettingsOwner(event.sender)
  if (display !== 'home' && display !== 'all') {
    throw new Error('La opción de visualización de los grupos guardados no es válida.')
  }
  if (currentSavedTabGroupsBarDisplay === display) return
  currentSavedTabGroupsBarDisplay = display
  persistBrowserState(owner)
  for (const browserSession of sessions.values()) {
    if (!browserSession.window.isDestroyed()) {
      browserSession.window.webContents.send('browser:saved-groups-bar-display-updated', display)
    }
    for (const tab of browserSession.tabs.values()) {
      const contents = tab.view?.webContents
      if (
        contents &&
        !contents.isDestroyed() &&
        (isHomeUrl(contents.getURL()) || isSettingsUrl(contents.getURL()))
      ) {
        contents.send('browser:saved-groups-bar-display-updated', display)
      }
    }
  }
})

ipcMain.handle(
  'browser:get-cinematic-lighting-renderer',
  (event): CinematicLightingRenderer => {
    getSettingsOwner(event.sender)
    return currentCinematicLightingRenderer
  }
)

ipcMain.handle(
  'browser:set-cinematic-lighting-renderer',
  (event, renderer: unknown): void => {
    const owner = getSettingsOwner(event.sender)
    if (renderer !== 'css' && renderer !== 'canvas') {
      throw new Error('La opción de iluminación cinematográfica no es válida.')
    }
    if (currentCinematicLightingRenderer === renderer) return
    currentCinematicLightingRenderer = renderer
    persistBrowserState(owner)
    for (const browserSession of sessions.values()) {
      if (!browserSession.window.isDestroyed()) {
        browserSession.window.webContents.send(
          'browser:cinematic-lighting-renderer-updated',
          renderer
        )
      }
      for (const tab of browserSession.tabs.values()) {
        const contents = tab.view?.webContents
        if (contents && !contents.isDestroyed() && isSettingsUrl(contents.getURL())) {
          contents.send('browser:cinematic-lighting-renderer-updated', renderer)
        }
      }
    }
  }
)

ipcMain.handle('browser:open-saved-tab-group', async (event, groupId: unknown) =>
  openSavedTabGroup(getSession(event.sender.id), groupId)
)

ipcMain.handle('browser:delete-saved-tab-group', async (event, groupId: unknown) => {
  getSession(event.sender.id)
  await deleteSavedTabGroup(groupId)
})

ipcMain.handle('home:get-saved-tab-groups', async (event): Promise<SavedTabGroup[]> => {
  getHomeOwner(event.sender)
  return loadSavedTabGroups()
})

ipcMain.handle('home:open-saved-tab-group', async (event, groupId: unknown): Promise<void> => {
  const { owner } = getHomeOwner(event.sender)
  await openSavedTabGroup(owner, groupId)
})

ipcMain.handle('home:delete-saved-tab-group', async (event, groupId: unknown): Promise<void> => {
  getHomeOwner(event.sender)
  await deleteSavedTabGroup(groupId)
})

ipcMain.handle('home:auth:get-user', (event): ElectronAuthUser | null => {
  getHomeOwner(event.sender)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  return electronAuthService.getUser()
})

ipcMain.handle(
  'home:get-suggestions',
  async (event, query: unknown, limit: unknown): Promise<BrowserSearchSuggestion[]> => {
    getHomeOwner(event.sender)
    if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
    if (typeof query !== 'string' || query.length > 120) {
      throw new Error('La búsqueda rápida no es válida.')
    }
    const normalizedLimit =
      typeof limit === 'number' && Number.isInteger(limit) ? Math.max(1, Math.min(limit, 20)) : 8
    return electronAuthService.getSearchSuggestions(query.trim(), normalizedLimit)
  }
)

ipcMain.handle(
  'home:auth:sign-in',
  async (event, email: unknown, password: unknown): Promise<ElectronAuthUser> => {
    getHomeOwner(event.sender)
    if (
      !electronAuthService ||
      typeof email !== 'string' ||
      email.length > 320 ||
      typeof password !== 'string' ||
      password.length > 1024
    ) {
      throw new Error('Los datos de acceso no son válidos.')
    }
    const user = await electronAuthService.signIn(email, password)
    broadcastElectronAuthUpdate({ user })
    return user
  }
)

ipcMain.handle(
  'home:auth:register',
  async (
    event,
    username: unknown,
    email: unknown,
    password: unknown,
    terms: unknown
  ): Promise<ElectronRegistrationResult> => {
    getHomeOwner(event.sender)
    if (
      !electronAuthService ||
      typeof username !== 'string' ||
      username.length > 50 ||
      typeof email !== 'string' ||
      email.length > 320 ||
      typeof password !== 'string' ||
      password.length > 100 ||
      typeof terms !== 'boolean'
    ) {
      throw new Error('Los datos de registro no son válidos.')
    }
    return electronAuthService.register(username, email, password, terms)
  }
)

ipcMain.handle(
  'home:auth:resend-verification',
  async (event, email: unknown): Promise<ElectronRegistrationResult> => {
    getHomeOwner(event.sender)
    if (!electronAuthService || typeof email !== 'string' || email.length > 320) {
      throw new Error('El correo electrónico no es válido.')
    }
    return electronAuthService.resendVerification(email)
  }
)

ipcMain.handle(
  'home:auth:verify-email-code',
  async (event, email: unknown, code: unknown): Promise<string> => {
    getHomeOwner(event.sender)
    if (
      !electronAuthService ||
      typeof email !== 'string' ||
      email.length > 320 ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code)
    ) {
      throw new Error('El correo o el código de verificación no son válidos.')
    }
    return electronAuthService.verifyEmailCode(email, code)
  }
)

ipcMain.handle('home:auth:google', async (event): Promise<void> => {
  getHomeOwner(event.sender)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  if (!jBrowserProtocolRegistered) {
    throw new Error(
      'No se pudo registrar el retorno de JBrowser. Reinicia la aplicación e inténtalo de nuevo.'
    )
  }
  await electronAuthService.beginGoogleSignIn()
})

ipcMain.handle('home:auth:sign-out', async (event): Promise<void> => {
  getHomeOwner(event.sender)
  if (!electronAuthService) throw new Error('El servicio de autenticación no está disponible.')
  try {
    await electronAuthService.signOut()
  } finally {
    broadcastElectronAuthUpdate({ user: electronAuthService.getUser() })
  }
})

ipcMain.handle('home:get-search-settings', (event): BrowserSearchSettings => {
  const { owner } = getHomeOwner(event.sender)
  return getSearchSettings(owner.searchEngines, owner.defaultSearchEngineId)
})

ipcMain.handle(
  'home:set-default-search-engine',
  (event, engineId: string): BrowserSearchSettings => {
    getHomeOwner(event.sender)
    if (typeof engineId !== 'string' || engineId.length > 128) {
      throw new Error('El proveedor de búsqueda seleccionado no es válido.')
    }
    return updateDefaultSearchEngine(engineId)
  }
)

ipcMain.handle('home:get-bookmarks', (event): BrowserHomeShortcut[] => {
  const { owner } = getHomeOwner(event.sender)
  return owner.homeBookmarks.map(({ title, url }) => ({ title, url }))
})

ipcMain.handle('home:get-background', (event): BrowserHomeBackground => {
  const { owner } = getHomeOwner(event.sender)
  return owner.homeBackground
})

ipcMain.handle('home-presentations:get-state', (event) => {
  getHomeOwner(event.sender)
  return getHomePresentationStore().getState()
})

ipcMain.handle('persistent-wallpaper:get-presentations', (event) => {
  getPersistentYoutubePlayerOwner(event.sender)
  return getHomePresentationStore().getState()
})

ipcMain.handle('persistent-wallpaper:get-activity', (event) => {
  const owner = getPersistentYoutubePlayerOwner(event.sender)
  return getPersistentYoutubePlaybackActivity(owner)
})

ipcMain.handle('persistent-wallpaper:report-error', (event, message) => {
  const owner = getPersistentYoutubePlayerOwner(event.sender)
  if (typeof message !== 'string' || message.length > 500) {
    throw new Error('El mensaje de error del reproductor no es válido.')
  }
  reportPersistentYoutubeError(owner, message)
})

ipcMain.handle('home:get-tab-playback-activity', (event) => {
  const { owner, tab } = getHomeOwner(event.sender)
  return getHomeTabPlaybackActivity(owner, tab)
})

ipcMain.handle(
  'home:report-wallpaper-playback',
  (
    event,
    wallpaperId: unknown,
    positionSeconds: unknown,
    slideIndex: unknown,
    activationId: unknown
  ): void => {
    const { owner, tab } = getHomeOwner(event.sender)
    if (
      typeof wallpaperId !== 'string' ||
      !/^[\da-f-]{36}$/i.test(wallpaperId) ||
      typeof positionSeconds !== 'number' ||
      !Number.isFinite(positionSeconds) ||
      positionSeconds < 0 ||
      typeof slideIndex !== 'number' ||
      !Number.isSafeInteger(slideIndex) ||
      slideIndex < 0 ||
      typeof activationId !== 'number' ||
      !Number.isSafeInteger(activationId) ||
      activationId < 0
    ) {
      throw new Error('La posición del fondo no es válida.')
    }
    const position = { wallpaperId, positionSeconds, slideIndex }
    owner.wallpaperPlaybackByTab.set(tab.state.id, position)
    if (
      activationId === owner.homePlaybackActivationId &&
      (tab.state.id === owner.activeTabId || tab.state.id === owner.lastHomeTabId)
    ) {
      owner.sharedWallpaperPlayback = position
    }
  }
)

ipcMain.handle('home-presentations:choose-folder', async (event) => {
  const { owner } = getHomeOwner(event.sender)
  const result = await dialog.showOpenDialog(owner.window, {
    properties: ['openDirectory'],
    title: 'Seleccionar carpeta de imágenes'
  })
  if (result.canceled || !result.filePaths[0]) {
    return getHomePresentationStore().getState()
  }
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().setFolder(result.filePaths[0])
  )
})

ipcMain.handle('home-presentations:refresh-folder', (event) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () => getHomePresentationStore().refreshFolder())
})

ipcMain.handle('home-presentations:create-collection', (event, name, description) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().createCollection(name, description)
  )
})

ipcMain.handle('home-presentations:update-collection', (event, id, name, description) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().updateCollection(id, name, description)
  )
})

ipcMain.handle('home-presentations:delete-collection', (event, id) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().deleteCollection(id)
  )
})

ipcMain.handle('home-presentations:add-images', async (event, collectionId) => {
  const { owner } = getHomeOwner(event.sender)
  const result = await dialog.showOpenDialog(owner.window, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Imágenes',
        extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']
      }
    ],
    title: 'Añadir imágenes a la colección'
  })
  if (result.canceled) return getHomePresentationStore().getState()
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().addImages(collectionId, result.filePaths)
  )
})

ipcMain.handle('home-presentations:remove-image', (event, collectionId, imageId) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().removeImage(collectionId, imageId)
  )
})

ipcMain.handle('home-presentations:reorder-images', (event, collectionId, imageIds) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().reorderImages(collectionId, imageIds)
  )
})

ipcMain.handle('home-presentations:set-settings', (event, settings: HomePresentationSettings) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().setSettings(settings)
  )
})

ipcMain.handle(
  'home-presentations:get-image',
  (event, source, imageId, collectionId, thumbnail) => {
    getHomeOwner(event.sender)
    return getHomePresentationStore().getImage(source, imageId, collectionId, thumbnail)
  }
)

ipcMain.handle('home-wallpapers:choose-files', async (event) => {
  const { owner } = getHomeOwner(event.sender)
  const result = await dialog.showOpenDialog(owner.window, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Imágenes y videos',
        extensions: [
          'jpg',
          'jpeg',
          'png',
          'webp',
          'avif',
          'gif',
          'mp4',
          'webm',
          'ogv',
          'm4v',
          'mov'
        ]
      }
    ],
    title: 'Añadir fondos'
  })
  if (result.canceled) return getHomePresentationStore().getState()
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().addWallpapers(result.filePaths)
  )
})

ipcMain.handle('home-wallpapers:add-files', (event, filePaths) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().addWallpapers(filePaths)
  )
})

ipcMain.handle('home-wallpapers:add-remote', (event, url, name) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().addRemoteWallpaper(url, name)
  )
})

ipcMain.handle('home-wallpapers:add-presentation', (event, source, collectionId) => {
  getHomeOwner(event.sender)
  if (source !== 'folder' && source !== 'collection') {
    throw new Error('El origen de la presentación no es válido.')
  }
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().addPresentationWallpaper(source, collectionId)
  )
})

ipcMain.handle('home-wallpapers:remove', (event, id) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().removeWallpaper(id)
  )
})

ipcMain.handle('home-wallpapers:set-active', async (event, id) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().setActiveWallpaper(id)
  )
})

ipcMain.handle('home-wallpapers:update', (event, id, updates) => {
  getHomeOwner(event.sender)
  return updateHomePresentations(event.sender.id, () =>
    getHomePresentationStore().updateWallpaper(id, updates)
  )
})

ipcMain.handle('home-wallpapers:get-asset', (event, id, thumbnail) => {
  getHomeOwner(event.sender)
  return getHomePresentationStore().getWallpaperAsset(id, thumbnail)
})

ipcMain.handle('browser:home', async (event, tabId: string): Promise<void> => {
  const session = getSession(event.sender.id)
  if (session.homeUrl) {
    await navigate(session, tabId, session.homeUrl)
    return
  }
  await navigate(session, tabId, HOME_URL)
})

ipcMain.handle(
  'browser:history-action',
  (event, tabId: string, action: 'back' | 'forward' | 'reload' | 'stop') => {
    const tab = getSession(event.sender.id).tabs.get(tabId)
    if (!tab?.view) return
    const contents = tab.view.webContents
    const history = contents.navigationHistory
    if (action === 'back' && history.canGoBack()) {
      markManualTimelineNavigation(tab)
      history.goBack()
    }
    if (action === 'forward' && history.canGoForward()) {
      markManualTimelineNavigation(tab)
      history.goForward()
    }
    if (action === 'reload') {
      markManualPageReload(tab)
      if (tab.failedNavigationUrl) {
        const failedUrl = tab.failedNavigationUrl
        tab.failedNavigationUrl = undefined
        tab.errorPageUrl = undefined
        void contents
          .executeJavaScript(`window.location.replace(${JSON.stringify(failedUrl)})`)
          .catch((error: unknown) => {
            if (tab.errorPageUrl) return
            console.error('No se pudo volver a cargar la página:', error)
            updateTab(getSession(event.sender.id), tab, { loading: false })
          })
      } else {
        contents.reload()
      }
    }
    if (action === 'stop') contents.stop()
  }
)

ipcMain.handle('browser:set-viewport', (event, bounds: BrowserViewportBounds | null) => {
  const session = getSession(event.sender.id)
  session.viewportOverlay = bounds?.overlay ?? false
  session.viewport = bounds
    ? {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.max(0, Math.round(bounds.width)),
        height: Math.max(0, Math.round(bounds.height))
      }
    : { ...session.viewport, width: 0, height: 0 }
  refreshPersistentYoutubePlayback(session)
})

ipcMain.handle('browser:open-window', () => createWindow())
ipcMain.handle('window:get-state', (event) => getSession(event.sender.id).window.isMaximized())
ipcMain.handle('window:get-browser-fullscreen', (event) =>
  getSession(event.sender.id).window.isFullScreen()
)
ipcMain.handle('window:toggle-browser-fullscreen', (event) => {
  const session = getSession(event.sender.id)
  toggleBrowserFullscreen(session)
})
ipcMain.on('browser:player-fullscreen-state', (event, fullscreen: unknown) => {
  if (typeof fullscreen !== 'boolean') return
  const session = viewOwners.get(event.sender.id)
  if (!session) return
  const activeTab = session.tabs.get(session.activeTabId)
  if (activeTab?.view?.webContents.id !== event.sender.id) return
  updatePlayerFullscreenState(session, activeTab.state.id, fullscreen)
})
ipcMain.handle('window:minimize', (event) => getSession(event.sender.id).window.minimize())
ipcMain.handle('window:toggle-maximize', (event) => {
  const window = getSession(event.sender.id).window
  if (window.isMaximized()) window.unmaximize()
  else window.maximize()
})
ipcMain.handle('window:close', (event) => getSession(event.sender.id).window.close())
ipcMain.handle('browser:devtools', (event, tabId: string) => {
  const tab = getSession(event.sender.id).tabs.get(tabId)
  if (tab?.view) toggleDevTools(tab.view.webContents)
})
ipcMain.handle('browser:zoom', (event, tabId: string, direction: -1 | 0 | 1) => {
  const tab = getSession(event.sender.id).tabs.get(tabId)
  if (!tab?.view) return
  if (direction === 0) tab.view.webContents.setZoomLevel(0)
  else tab.view.webContents.setZoomLevel(tab.view.webContents.getZoomLevel() + direction * 0.5)
})
ipcMain.handle('browser:set-tab-audio-muted', (event, tabId: string, muted: boolean) => {
  const owner = getSession(event.sender.id)
  if (typeof tabId !== 'string' || typeof muted !== 'boolean') {
    throw new Error('La solicitud para cambiar el audio de la pestaña no es válida.')
  }
  const tab = owner.tabs.get(tabId)
  if (!tab?.view || tab.view.webContents.isDestroyed()) {
    throw new Error('La pestaña ya no está disponible.')
  }
  const contents = tab.view.webContents
  contents.setAudioMuted(muted)
  updateTabAudioState(owner, tab, { audioMuted: contents.isAudioMuted() }, true)
})

ipcMain.handle('browser:get-site-info', (event, tabId: string) => {
  if (typeof tabId !== 'string') throw new Error('El identificador de pestaña no es válido.')
  return getSiteInfo(getSession(event.sender.id), tabId)
})

ipcMain.handle(
  'browser:set-site-permission',
  async (event, tabId: string, permission: SitePermission, allowed: boolean) => {
    const owner = getSession(event.sender.id)
    if (
      typeof tabId !== 'string' ||
      !sitePermissionNames.includes(permission) ||
      typeof allowed !== 'boolean'
    ) {
      throw new Error('La configuración de permisos del sitio no es válida.')
    }
    const tab = owner.tabs.get(tabId)
    const contents = tab?.view?.webContents
    const origin = contents && !contents.isDestroyed() ? getWebOrigin(contents.getURL()) : undefined
    if (!origin) throw new Error('Los permisos solo se pueden cambiar para un sitio HTTP o HTTPS.')

    const previousSettings = sitePermissions.get(origin)
    sitePermissions.set(origin, { ...previousSettings, [permission]: allowed })
    try {
      persistSitePermissions()
    } catch (error) {
      if (previousSettings) sitePermissions.set(origin, previousSettings)
      else sitePermissions.delete(origin)
      throw error
    }
    return getSiteInfo(owner, tabId)
  }
)

ipcMain.handle('browser:clear-site-data', async (event, tabId: string): Promise<boolean> => {
  const owner = getSession(event.sender.id)
  if (typeof tabId !== 'string') throw new Error('El identificador de pestaña no es válido.')
  const tab = owner.tabs.get(tabId)
  const contents = tab?.view?.webContents
  if (!contents || contents.isDestroyed()) throw new Error('La pestaña ya no está disponible.')
  const origin = getWebOrigin(contents.getURL())
  if (!origin) throw new Error('Los datos solo se pueden borrar para un sitio HTTP o HTTPS.')

  const confirmation = await dialog.showMessageBox(owner.window, {
    type: 'warning',
    title: 'Eliminar cookies y datos del sitio',
    message: `¿Quieres eliminar las cookies y los datos de ${new URL(origin).host}?`,
    detail:
      'Se borrarán cookies, almacenamiento local, bases de datos, caché y service workers de este origen. Esta acción no se puede deshacer.',
    buttons: ['Cancelar', 'Eliminar datos'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })
  if (confirmation.response !== 1) return false
  if (
    owner.tabs.get(tabId) !== tab ||
    tab.view?.webContents !== contents ||
    contents.isDestroyed() ||
    getWebOrigin(contents.getURL()) !== origin
  ) {
    throw new Error('La página cambió durante la confirmación; vuelve a intentarlo.')
  }

  await contents.session.clearStorageData({
    origin,
    storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'serviceworkers', 'cachestorage']
  })
  return true
})

app.on('before-quit', (event) => {
  if (!sessionCookieQuitFlushStarted) {
    sessionCookieQuitFlushStarted = true
    event.preventDefault()
    if (!browserHistoryQuitting) {
      browserHistoryQuitting = true
      if (
        activeBrowserHistorySession &&
        activeBrowserHistorySessionId === activeBrowserHistorySession.historySessionId
      ) {
        recordHistoryActivity(activeBrowserHistorySession, 'session_ended', undefined, {}, true)
      }
      activeBrowserHistorySessionId = undefined
    }
    if (sessionCookieSaveTimer) {
      clearTimeout(sessionCookieSaveTimer)
      sessionCookieSaveTimer = undefined
    }
    persistBrowserState()
    void (async () => {
      try {
        await persistSessionCookies()
      } catch (error) {
        reportSessionCookiePersistenceError(error)
      }
      try {
        await browserHistorySyncTask
      } catch (error) {
        console.error('No se pudo sincronizar el cierre del navegador:', error)
      }
      try {
        await browserTabGroupsSyncTask
      } catch (error) {
        console.error('No se pudieron guardar los grupos de pestañas antes del cierre:', error)
      }
      app.quit()
    })()
    return
  }
})

app.on('will-quit', (event) => {
  if (!sessionCookieQuitFlushStarted) return
  if (!sessionHistoryQuitFlushStarted) {
    sessionHistoryQuitFlushStarted = true
    event.preventDefault()
    void (async () => {
      try {
        await browserHistorySyncTask
      } catch (error) {
        console.error('No se pudo sincronizar el cierre del navegador:', error)
      }
      app.quit()
    })()
    return
  }
  activeBrowserHistorySession = undefined
  browserHistoryStore?.close()
  browserHistoryStore = undefined
})

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'navegador',
    privileges: { standard: true, secure: true }
  }
])

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return
  electronApp.setAppUserModelId('com.navegador.desktop')
  registerJBrowserProtocolClient()
  electronAuthService = new ElectronAuthService()
  const startupCallback = process.argv.find((argument) => argument.startsWith('jbrowser:'))
  const initialCallback = queuedJBrowserCallback ?? startupCallback
  queuedJBrowserCallback = null
  if (initialCallback) handleJBrowserCallback(initialCallback)
  restoreSitePermissions()
  registerSitePermissionHandlers()
  registerSiteCertificateListener()
  browserHistoryStore = new BrowserHistoryStore(
    join(app.getPath('userData'), 'browser-history.sqlite')
  )
  try {
    if (electronAuthService.getUser()) {
      const registrationTask = electronAuthService
        .registerHistoryDevice(
          getHistoryDeviceInfo(browserHistoryStore.getInstallationId()),
          browserHistoryStore.isInteractionTrackingEnabled()
        )
        .then(() => {
          browserHistorySyncError = undefined
          broadcastHistoryUpdated()
          for (const browserSession of sessions.values()) {
            void synchronizeTabGroups(browserSession)
          }
        })
      browserHistoryDeviceRegistrationTask = registrationTask
      void registrationTask.catch((error: unknown) => {
        browserHistorySyncError =
          error instanceof Error
            ? error.message
            : 'No se pudo asociar el dispositivo al historial.'
        console.error('No se pudo asociar el dispositivo al historial:', error)
      })
    }
  } catch (error) {
    browserHistorySyncError =
      error instanceof Error ? error.message : 'No se pudo leer la sesión guardada.'
    console.error('No se pudo leer la sesión para sincronizar el historial:', error)
  }
  homePresentationStore = new HomePresentationStore(app.getPath('userData'))
  registerInternalProtocol()
  registerYouTubeReferrer()
  extensionManager = new ExtensionManager()
  await extensionManager.initialize()
  extensionPopupManager = new ExtensionPopupManager(session.defaultSession)
  session.defaultSession.on('will-download', (_event, item, contents) => {
    const owner = viewOwners.get(contents.id)
    if (!owner) return
    const origin = getWebOrigin(contents.getURL())
    if (origin && !getSitePermission(origin, 'automaticDownloads')) {
      item.cancel()
      return
    }

    const download: BrowserDownload = {
      id: randomUUID(),
      filename: item.getFilename(),
      url: item.getURL(),
      path: item.getSavePath(),
      status: 'progressing',
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes()
    }
    owner.downloads.unshift(download)
    if (owner.downloads.length > 100) owner.downloads.length = 100

    const updateDownload = (status: BrowserDownload['status']): void => {
      if (owner.window.isDestroyed()) return
      download.path = item.getSavePath()
      download.status = status
      download.receivedBytes = item.getReceivedBytes()
      download.totalBytes = item.getTotalBytes()
      owner.window.webContents.send('browser:download-updated', download)
    }

    updateDownload('progressing')
    item.on('updated', (_event, state) => updateDownload(state))
    item.once('done', (_event, state) => updateDownload(state))
  })
  try {
    await restoreSessionCookies()
  } catch (error) {
    reportSessionCookiePersistenceError(error, 'recuperar')
  }
  session.defaultSession.cookies.on('changed', scheduleSessionCookiePersistence)
  const restoredState = readPersistedState()
  currentAutoplayMode = restoredState?.autoplayMode ?? defaultAutoplayMode
  currentSavedTabGroupsBarDisplay = restoredState?.savedTabGroupsBarDisplay ?? 'home'
  currentCinematicLightingRenderer =
    restoredState?.cinematicLightingRenderer ?? 'css'
  currentAppearanceSettings =
    restoredState?.appearanceSettings && isAppearanceSettings(restoredState.appearanceSettings)
      ? { ...restoredState.appearanceSettings }
      : { ...defaultAppearanceSettings }
  currentSearchEngines = restoredState?.searchEngines ?? []
  currentDefaultSearchEngineId = restoredState?.defaultSearchEngineId ?? null
  currentHomeUrl = restoredState?.homeUrl ?? ''
  currentAdBlockSettings = restoredState?.adBlockSettings ?? { ...defaultAdBlockSettings }
  adBlockerManager = new AdBlockerManager(session.defaultSession)
  adBlockerManager.setSettings(currentAdBlockSettings)
  const adBlockerInitialization = adBlockerManager.initialize()
  autoUpdaterService = new AutoUpdaterService()
  autoUpdaterService.onStateUpdated((state) => {
    for (const browserSession of sessions.values()) {
      if (!browserSession.window.isDestroyed()) {
        browserSession.window.webContents.send('browser-update:state-changed', state)
      }
    }
  })
  createRestoredWindows(restoredState)
  autoUpdaterService.scheduleStartupCheck()
  void adBlockerInitialization.then(() => {
    const status = adBlockerManager?.getStatus() ?? { state: 'error' as const }
    for (const browserSession of sessions.values()) {
      if (status.state === 'ready') {
        for (const tab of browserSession.tabs.values()) {
          if (
            tab.view &&
            !tab.view.webContents.isDestroyed() &&
            isHttpUrl(tab.view.webContents.getURL())
          ) {
            markManualPageReload(tab)
            tab.view.webContents.reload()
          }
        }
      }
      if (!browserSession.window.isDestroyed()) {
        browserSession.window.webContents.send('browser:adblock-status-updated', status)
      }
      for (const tab of browserSession.tabs.values()) {
        const contents = tab.view?.webContents
        if (
          contents &&
          !contents.isDestroyed() &&
          isSettingsUrl(contents.getURL())
        ) {
          contents.send('browser:adblock-status-updated', status)
        }
      }
    }
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const state = readPersistedState()
      currentAutoplayMode = state?.autoplayMode ?? currentAutoplayMode
      currentSavedTabGroupsBarDisplay =
        state?.savedTabGroupsBarDisplay ?? currentSavedTabGroupsBarDisplay
      currentCinematicLightingRenderer =
        state?.cinematicLightingRenderer ?? currentCinematicLightingRenderer
      currentAppearanceSettings =
        state?.appearanceSettings && isAppearanceSettings(state.appearanceSettings)
          ? { ...state.appearanceSettings }
          : currentAppearanceSettings
      currentSearchEngines = state?.searchEngines ?? currentSearchEngines
      currentDefaultSearchEngineId = state?.defaultSearchEngineId ?? currentDefaultSearchEngineId
      currentHomeUrl = state?.homeUrl ?? currentHomeUrl
      currentAdBlockSettings = state?.adBlockSettings ?? currentAdBlockSettings
      adBlockerManager?.setSettings(currentAdBlockSettings)
      createRestoredWindows(state)
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
