import type { ElectronAPI } from '@electron-toolkit/preload'
import type { CinematicLightingState } from '../shared/cinematic-lighting'

export interface BrowserTab {
  id: string
  title: string
  url: string
  favicon: string
  faviconCandidates?: string[]
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  audioPlaying: boolean
  audioMuted: boolean
  groupId?: string
}

export interface BrowserTabAudioState {
  tabId: string
  audioPlaying: boolean
  audioMuted: boolean
}

export type SitePermission =
  'camera' | 'microphone' | 'location' | 'notifications' | 'popups' | 'automaticDownloads'

export interface SiteCookieInfo {
  name: string
  domain: string
  secure: boolean
  httpOnly: boolean
  session: boolean
}

export interface SiteCertificateError {
  error: string
  subjectName: string
  issuerName: string
  fingerprint: string
  validExpiry: number
}

export interface SiteInfo {
  tabId: string
  url: string
  origin: string
  domain: string
  protocol: string
  connectionState: 'secure' | 'not-secure' | 'certificate-error' | 'internal' | 'unknown'
  certificateError?: SiteCertificateError
  permissions: Record<SitePermission, boolean>
  cookies: SiteCookieInfo[]
  otherSiteDataCanBeCleared: boolean
}

export type TabGroupColor =
  'gray' | 'blue' | 'red' | 'yellow' | 'green' | 'pink' | 'purple' | 'cyan'

export interface TabGroup {
  id: string
  savedGroupId?: string
  title: string
  color: TabGroupColor
  collapsed: boolean
  tabIds: string[]
}

export interface SavedTabGroupTab {
  id: string
  url: string
  title: string
  sortOrder: number
}

export interface SavedTabGroup {
  id: string
  title: string
  color: TabGroupColor
  collapsed: boolean
  sortOrder: number
  tabs: SavedTabGroupTab[]
}

export interface BrowserOrganization {
  tabs: BrowserTab[]
  groups: TabGroup[]
  activeTabId: string
  workspaceId: string | null
  workspaceContextId: string
  autoplayMode: AutoplayMode
  adBlockSettings: AdBlockSettings
  searchEngines: BrowserSearchEngine[]
  defaultSearchEngineId: string | null
  homeUrl: string
}

export interface AdBlockSettings {
  network: boolean
  cosmetic: boolean
  advanced: boolean
}

export interface AdBlockStatus {
  state: 'loading' | 'ready' | 'error'
  message?: string
}

export interface AdBlockSettingsResult {
  settings: AdBlockSettings
  reloadedTabCount: number
}

export type AutoplayMode = 'allow-all' | 'allow-muted' | 'require-interaction'

export type BrowserChromeProfile = 'compact' | 'normal' | 'comfortable' | 'custom'

export interface BrowserAppearanceSettings {
  profile: BrowserChromeProfile
  tabBarHeight: number
  navigationBarHeight: number
  iconSize: number
  spacing: number
  buttonSize: number
}

export interface AutoplayModeResult {
  autoplayMode: AutoplayMode
  recreatedTabCount: number
}

export type BrowserSourceId = 'chrome-stable' | 'chrome-beta' | 'chrome-dev' | 'chromium'

export type BrowserImportCategory =
  'bookmarks' | 'history' | 'search-engines' | 'settings' | 'autofill' | 'passwords' | 'open-tabs'

export interface BrowserSource {
  id: BrowserSourceId
  name: string
}

export interface BrowserProfile {
  id: string
  name: string
}

export interface BrowserBookmark {
  title: string
  url: string
  folderPath?: string
}

export interface BrowserHistoryItem {
  title: string
  url: string
  lastVisited?: number
}

export interface BrowserHistoryVisit {
  id: string
  title: string
  url: string
  domain: string
  faviconUrl: string | null
  faviconFallbackUrl: string | null
  visitedAt: number
  tabId?: string | null
  sessionId?: string | null
  deviceId?: string
  deviceName?: string
  devicePlatform?: BrowserDevicePlatform
  canDelete?: boolean
}

export type BrowserActivityType =
  | 'session_started'
  | 'session_ended'
  | 'window_focused'
  | 'window_blurred'
  | 'tab_opened'
  | 'tab_activated'
  | 'tab_closed'
  | 'tab_reordered'
  | 'navigation'
  | 'page_reloaded'
  | 'page_interaction'

export type BrowserNavigationSource = 'manual' | 'automatic'

export interface BrowserActivityEvent {
  id: string
  sessionId: string
  windowId?: string
  tabId: string | null
  previousTabId?: string | null
  tabSortOrder: number | null
  tabTitle: string | null
  navigationSource: BrowserNavigationSource | null
  type: BrowserActivityType
  interactionType:
    | 'link_click'
    | 'button_click'
    | 'media_play'
    | 'media_pause'
    | 'scroll'
    | 'form_submit'
    | 'other'
    | null
  targetType: 'link' | 'button' | 'media' | 'form' | 'page' | 'other' | null
  url: string | null
  title: string | null
  destinationUrl: string | null
  occurredAt: number
}

export interface BrowserDevice {
  id: string
  name: string
  lastSeenAt: number
  platform: BrowserDevicePlatform
}

export type BrowserDevicePlatform = 'windows' | 'macos' | 'linux' | 'android' | 'unknown'

export interface BrowserHistoryPage {
  visits: BrowserHistoryVisit[]
  hasMore: boolean
  checkedAt: number
  deviceStatuses: BrowserHistoryDeviceStatus[]
  navigationSyncStatus?: BrowserHistoryNavigationSyncStatus
  syncError?: string
}

export interface BrowserHistoryDeviceStatus {
  deviceId: string
  deviceName: string
  eventCount: number
  eventTypes: Record<string, number>
  navigationEventCount: number
  navigationCount: number
  matchingVisitCount: number
}

export interface BrowserHistoryNavigationSyncStatus {
  state: 'not_detected' | 'pending' | 'saved' | 'verified' | 'error'
  occurredAt?: number
  url?: string
  message?: string
}

export interface BrowserHistoryQuery {
  query: string
  offset: number
  limit: number
}

export interface BrowserHistoryAPI {
  getListPage: (query: BrowserHistoryQuery, deviceIds: string[]) => Promise<BrowserHistoryPage>
  getTimeline: (deviceId?: string) => Promise<{
    deviceId: string
    localDeviceId: string
    localDevicePlatform: BrowserDevicePlatform
    events: BrowserActivityEvent[]
    devices: BrowserDevice[]
    interactionTrackingEnabled: boolean
    syncError?: string
  }>
  setInteractionTracking: (enabled: boolean) => Promise<void>
  deleteVisits: (ids: string[]) => Promise<void>
  clear: () => Promise<void>
  open: (url: string, disposition: 'current' | 'new') => Promise<void>
  copyUrl: (url: string) => Promise<void>
  copyText: (text: string) => Promise<void>
  onUpdated: (callback: () => void) => () => void
}

export interface BrowserHomeShortcut {
  title: string
  url: string
}

export interface ElectronAuthUser {
  id: number
  nombreUsuario: string
  correo: string
  nombre: string | null
  apellido: string | null
  correoVerificado: boolean
  roles: string[]
}

export interface BrowserWorkspace {
  id: string
  name: string
  color: string
  themeId: string
  sortOrder: number
  isDefault: boolean
  revision: number
}

export interface BrowserWorkspaceSnapshot {
  tabs: BrowserTab[]
  groups: TabGroup[]
  activeTabId: string
}

export interface BrowserWorkspaceInput {
  name: string
  color: string
  themeId: string
}

export interface ElectronAuthUpdate {
  user: ElectronAuthUser | null
  error?: string
}

export interface ElectronRegistrationResult {
  message: string
  emailSent: boolean
}

export type BrowserHomeBackground = 'blue' | 'violet' | 'green'
export type SavedTabGroupsBarDisplay = 'home' | 'all'
export type CinematicLightingRenderer = 'css' | 'canvas'

export interface SavedTabGroupsBarSettingsAPI {
  getSavedTabGroupsBarDisplay: () => Promise<SavedTabGroupsBarDisplay>
  setSavedTabGroupsBarDisplay: (display: SavedTabGroupsBarDisplay) => Promise<void>
  onSavedTabGroupsBarDisplayUpdated: (
    callback: (display: SavedTabGroupsBarDisplay) => void
  ) => () => void
}

export interface CinematicLightingSettingsAPI {
  getCinematicLightingRenderer: () => Promise<CinematicLightingRenderer>
  setCinematicLightingRenderer: (renderer: CinematicLightingRenderer) => Promise<void>
  onCinematicLightingRendererUpdated: (
    callback: (renderer: CinematicLightingRenderer) => void
  ) => () => void
}

export interface BrowserHomeAPI extends SavedTabGroupsBarSettingsAPI {
  navigate: (input: string) => Promise<void>
  getSuggestions: (query: string, limit?: number) => Promise<BrowserSearchSuggestion[]>
  getSavedTabGroups: () => Promise<SavedTabGroup[]>
  openSavedTabGroup: (groupId: string) => Promise<void>
  deleteSavedTabGroup: (groupId: string) => Promise<void>
  onSavedTabGroupsUpdated: (callback: () => void) => () => void
  getAuthUser: () => Promise<ElectronAuthUser | null>
  signIn: (email: string, password: string) => Promise<ElectronAuthUser>
  register: (
    username: string,
    email: string,
    password: string,
    terms: boolean
  ) => Promise<ElectronRegistrationResult>
  verifyEmailCode: (email: string, code: string) => Promise<string>
  resendVerification: (email: string) => Promise<ElectronRegistrationResult>
  beginGoogleSignIn: () => Promise<void>
  signOut: () => Promise<void>
  onAuthChanged: (callback: (update: ElectronAuthUpdate) => void) => () => void
  getSearchSettings: () => Promise<BrowserSearchSettings>
  setDefaultSearchEngine: (engineId: string) => Promise<BrowserSearchSettings>
  onSearchSettingsUpdated: (callback: (settings: BrowserSearchSettings) => void) => () => void
  getBookmarks: () => Promise<BrowserHomeShortcut[]>
  onBookmarksUpdated: (callback: (bookmarks: BrowserHomeShortcut[]) => void) => () => void
  getBackground: () => Promise<BrowserHomeBackground>
  getPresentations: () => Promise<HomePresentationState>
  onPresentationsUpdated: (callback: () => void) => () => void
  getTabPlaybackActivity: () => Promise<HomeTabPlaybackActivity>
  onTabPlaybackActivityChanged: (
    callback: (activity: HomeTabPlaybackActivity) => void
  ) => () => void
  reportWallpaperPlayback: (
    wallpaperId: string,
    positionSeconds: number,
    slideIndex: number,
    activationId: number
  ) => Promise<void>
  choosePresentationFolder: () => Promise<HomePresentationState>
  refreshPresentationFolder: () => Promise<HomePresentationState>
  createPresentationCollection: (
    name: string,
    description: string
  ) => Promise<HomePresentationState>
  updatePresentationCollection: (
    id: string,
    name: string,
    description: string
  ) => Promise<HomePresentationState>
  deletePresentationCollection: (id: string) => Promise<HomePresentationState>
  addPresentationImages: (collectionId: string) => Promise<HomePresentationState>
  removePresentationImage: (collectionId: string, imageId: string) => Promise<HomePresentationState>
  reorderPresentationImages: (
    collectionId: string,
    imageIds: string[]
  ) => Promise<HomePresentationState>
  setPresentationSettings: (settings: HomePresentationSettings) => Promise<HomePresentationState>
  getPresentationImage: (
    source: 'folder' | 'collection',
    imageId: string,
    collectionId?: string,
    thumbnail?: boolean
  ) => Promise<HomePresentationImageData>
  addDynamicWallpapers: (paths: string[]) => Promise<HomePresentationState>
  chooseDynamicWallpaperFiles: () => Promise<HomePresentationState>
  addDroppedDynamicWallpapers: (files: File[]) => Promise<HomePresentationState>
  addRemoteWallpaper: (url: string, name: string) => Promise<HomePresentationState>
  addPresentationWallpaper: (
    source: 'folder' | 'collection',
    collectionId?: string
  ) => Promise<HomePresentationState>
  removeDynamicWallpaper: (id: string) => Promise<HomePresentationState>
  setActiveDynamicWallpaper: (id: string | null) => Promise<HomePresentationState>
  updateDynamicWallpaper: (
    id: string,
    updates: HomeDynamicWallpaperUpdate
  ) => Promise<HomePresentationState>
  getDynamicWallpaperAsset: (id: string, thumbnail?: boolean) => Promise<HomePresentationImageData>
  onDynamicWallpaperError: (callback: (message: string) => void) => () => void
}

export interface BrowserPersistentWallpaperAPI {
  getPresentations: () => Promise<HomePresentationState>
  onPresentationsUpdated: (callback: () => void) => () => void
  getPlaybackActivity: () => Promise<HomeTabPlaybackActivity>
  onPlaybackActivityChanged: (callback: (activity: HomeTabPlaybackActivity) => void) => () => void
  reportError: (message: string) => Promise<void>
}

export type HomePresentationSource = 'none' | 'folder' | 'collection'
export type HomePresentationInterval = 5 | 10 | 30 | 60 | 300 | 600
export type HomePresentationOrder = 'sequential' | 'random'
export type HomePresentationTransition = 'fade' | 'ken-burns'
export type HomePresentationFit = 'cover' | 'contain'

export interface HomePresentationSettings {
  source: HomePresentationSource
  collectionId: string | null
  intervalSeconds: HomePresentationInterval
  order: HomePresentationOrder
  transition: HomePresentationTransition
  fit: HomePresentationFit
  dim: number
  autoplay: boolean
}

export interface HomePresentationImage {
  id: string
  name: string
}

export interface HomePresentationCollection {
  id: string
  name: string
  description: string
  images: HomePresentationImage[]
}

export interface HomePresentationState {
  settings: HomePresentationSettings
  folderName: string | null
  folderError: string | null
  folderImages: HomePresentationImage[]
  collections: HomePresentationCollection[]
  wallpapers: HomeDynamicWallpaper[]
  activeWallpaperId: string | null
}

export interface HomePresentationImageData {
  mimeType: string
  bytes: Uint8Array
}

export type HomeDynamicWallpaperKind = 'image' | 'video' | 'youtube' | 'web' | 'presentation'
export type HomeDynamicWallpaperSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2
export type HomeTabPlaybackMode = 'resume' | 'restart' | 'synchronize'
export type HomeNonHomePlaybackMode = 'continue-audio' | 'mute-continue' | 'mute-pause'

export interface HomeWallpaperPlaybackPosition {
  wallpaperId: string
  positionSeconds: number
  slideIndex: number
}

export interface HomeTabPlaybackActivity {
  isActiveHomeTab: boolean
  activeTabIsHome: boolean
  isPlaybackOwner: boolean
  persistentWallpaperId: string | null
  activationId: number
  windowMinimized: boolean
  tabPlayback: HomeWallpaperPlaybackPosition | null
  sharedPlayback: HomeWallpaperPlaybackPosition | null
}

export interface HomeDynamicWallpaperSettings {
  fit: HomePresentationFit
  volume: number
  muted: boolean
  autoplay: boolean
  loop: boolean
  dim: number
  blur: number
  speed: HomeDynamicWallpaperSpeed
  pauseWhenMinimized: boolean
  pauseWhenInactive: boolean
  tabPlaybackMode: HomeTabPlaybackMode
  nonHomePlayback: HomeNonHomePlaybackMode
  interactive: boolean
  transition: HomePresentationTransition
  intervalSeconds: HomePresentationInterval
  order: HomePresentationOrder
}

export interface HomeDynamicWallpaper {
  id: string
  kind: HomeDynamicWallpaperKind
  name: string
  description: string
  assetId: string | null
  url: string | null
  settings: HomeDynamicWallpaperSettings
  presentationSource?: 'folder' | 'collection'
  presentationCollectionId?: string
}

export type HomeDynamicWallpaperUpdate = Partial<
  Pick<HomeDynamicWallpaper, 'name' | 'description' | 'settings'>
>

export interface BrowserSearchEngine {
  id: string
  name: string
  keyword: string
  searchUrl: string
  isDefault: boolean
}

export interface BrowserSearchSettings {
  searchEngines: BrowserSearchEngine[]
  defaultSearchEngineId: string
}

export interface BrowserAutofillEntry {
  name: string
  value: string
  useCount: number
  lastUsed?: number
}

export interface BrowserImportRequest {
  browserId: BrowserSourceId
  profileId: string
  categories: BrowserImportCategory[]
}

export interface BrowserImportCategoryPreview {
  category: BrowserImportCategory
  count: number
  available: boolean
  message: string
  examples: string[]
}

export interface BrowserImportPreview {
  browserName: string
  profileName: string
  categories: BrowserImportCategoryPreview[]
  warnings: string[]
}

export interface BrowserImportProgress {
  completed: number
  total: number
  message: string
}

export interface BrowserImportResult {
  browserName: string
  profileName: string
  importedCategories: BrowserImportCategory[]
  bookmarks: BrowserBookmark[]
  history: BrowserHistoryItem[]
  searchEngines: BrowserSearchEngine[]
  autofill: BrowserAutofillEntry[]
  autofillCount: number
  homeUrl?: string
  homeUrlIsNewTab?: boolean
  warnings: string[]
}

export type BrowserExtensionSource = 'chrome-web-store' | 'local-crx' | 'developer-folder'

export interface BrowserExtensionInfo {
  id: string
  name: string
  version: string
  enabled: boolean
  pinned: boolean
  pinnedOrder: number
  source: BrowserExtensionSource
  signatureVerified: boolean
  permissions: string[]
  hostPermissions: string[]
  warnings: string[]
  incompatibilities: string[]
  hasPopup: boolean
  hasOptionsPage: boolean
  error?: string
}

export interface BrowserExtensionState {
  extensions: BrowserExtensionInfo[]
  warnings: string[]
}

export interface StagedBrowserExtension {
  token: string
  id?: string
  name: string
  version: string
  source: BrowserExtensionSource
  permissions: string[]
  hostPermissions: string[]
  warnings: string[]
  incompatibilities: string[]
  signatureVerified: boolean
}

export interface ExtensionInstallProgress {
  phase: string
  receivedBytes: number
  totalBytes: number
}

export interface BrowserBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface BrowserViewportBounds extends BrowserBounds {
  overlay: boolean
}

export interface BrowserDownload {
  id: string
  filename: string
  url: string
  path: string
  status: 'progressing' | 'completed' | 'cancelled' | 'interrupted'
  receivedBytes: number
  totalBytes: number
}

export type BrowserUpdateStatus =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export type BrowserUpdateErrorStage = 'check' | 'download' | 'install'

export type BrowserUpdateErrorCode =
  | 'no-releases'
  | 'network'
  | 'repository-inaccessible'
  | 'metadata-missing'
  | 'metadata-invalid'
  | 'download-failed'
  | 'install-failed'
  | 'check-failed'
  | 'cancelled'

export interface BrowserUpdateState {
  status: BrowserUpdateStatus
  supported: boolean
  currentVersion: string
  latestVersion?: string
  releaseDate?: string
  releaseNotes?: string
  checkedAt?: number
  progressPercent?: number
  transferredBytes?: number
  totalBytes?: number
  message?: string
  errorStage?: BrowserUpdateErrorStage
  errorCode?: BrowserUpdateErrorCode
}

export type HistoryAction = 'back' | 'forward' | 'reload' | 'stop'

export interface BrowserAPI extends SavedTabGroupsBarSettingsAPI, CinematicLightingSettingsAPI {
  getTabs: () => Promise<BrowserOrganization>
  getAuthUser: () => Promise<ElectronAuthUser | null>
  getSuggestions: (query: string, limit?: number) => Promise<BrowserSearchSuggestion[]>
  onAuthChanged: (callback: (update: ElectronAuthUpdate) => void) => () => void
  getWorkspaces: () => Promise<BrowserWorkspace[]>
  createWorkspace: (workspace: BrowserWorkspaceInput) => Promise<BrowserWorkspace>
  updateWorkspace: (id: string, workspace: BrowserWorkspaceInput) => Promise<BrowserWorkspace>
  deleteWorkspace: (id: string) => Promise<void>
  switchWorkspace: (
    id: string,
    snapshot?: BrowserWorkspaceSnapshot
  ) => Promise<BrowserOrganization>
  getDownloads: () => Promise<BrowserDownload[]>
  getUpdateState: () => Promise<BrowserUpdateState>
  checkForUpdates: () => Promise<BrowserUpdateState>
  installUpdate: () => Promise<void>
  newTab: () => Promise<{ tab: BrowserTab; activeTabId: string }>
  reorderTab: (
    tabId: string,
    beforeTabId: string | undefined,
    groupId: string | null
  ) => Promise<BrowserOrganization>
  transferTab: (
    tabId: string,
    beforeTabId: string | undefined,
    groupId: string | null
  ) => Promise<BrowserOrganization>
  detachTab: (tabId: string, screenX: number, screenY: number) => Promise<void>
  activateTab: (tabId: string) => Promise<void>
  closeTab: (tabId: string) => Promise<BrowserOrganization>
  closeOtherTabs: (tabId: string) => Promise<BrowserOrganization>
  duplicateTab: (tabId: string) => Promise<BrowserOrganization>
  createTabGroup: (
    tabId: string,
    title: string,
    color: TabGroupColor
  ) => Promise<BrowserOrganization>
  updateTabGroup: (
    groupId: string,
    updates: { title?: string; color?: TabGroupColor; collapsed?: boolean }
  ) => Promise<BrowserOrganization>
  copyText: (text: string) => Promise<void>
  removeTabGroup: (groupId: string) => Promise<BrowserOrganization>
  deleteTabGroup: (groupId: string) => Promise<BrowserOrganization>
  moveTabGroupToWindow: (groupId: string) => Promise<void>
  moveTabToGroup: (
    tabId: string,
    groupId: string | null,
    beforeTabId?: string
  ) => Promise<BrowserOrganization>
  reorderTabGroup: (groupId: string, beforeTabId?: string) => Promise<BrowserOrganization>
  reorderTabGroups: (groupIds: string[]) => Promise<BrowserOrganization>
  closeTabGroup: (groupId: string) => Promise<BrowserOrganization>
  getSavedTabGroups: () => Promise<SavedTabGroup[]>
  openSavedTabGroup: (groupId: string) => Promise<void>
  deleteSavedTabGroup: (groupId: string) => Promise<void>
  onSavedTabGroupsUpdated: (callback: () => void) => () => void
  openTabGroupMenu: (groupId: string, point: { x: number; y: number }) => Promise<void>
  resizeTabGroupMenu: (height: number) => Promise<void>
  closeTabGroupMenu: () => Promise<void>
  openWorkspaceMenu: (anchor: BrowserBounds) => Promise<void>
  closeWorkspaceMenu: () => Promise<void>
  resizeWorkspaceMenu: (height: number) => Promise<void>
  openTabContextMenu: (tabId: string, point: { x: number; y: number }) => Promise<void>
  closeTabContextMenu: () => Promise<void>
  setAutoplayMode: (mode: AutoplayMode) => Promise<AutoplayModeResult>
  getAutoplayMode: () => Promise<AutoplayMode>
  getAdBlockStatus: () => Promise<AdBlockStatus>
  setAdBlockSettings: (settings: AdBlockSettings) => Promise<AdBlockSettingsResult>
  onAdBlockStatusUpdated: (callback: (status: AdBlockStatus) => void) => () => void
  detectImportSources: () => Promise<BrowserSource[]>
  getImportProfiles: (browserId: BrowserSourceId) => Promise<BrowserProfile[]>
  previewBrowserImport: (request: BrowserImportRequest) => Promise<BrowserImportPreview>
  importBrowserData: (request: BrowserImportRequest) => Promise<BrowserImportResult>
  migrateLegacyHistory: (items: BrowserHistoryItem[]) => Promise<number>
  importHistory: (items: BrowserHistoryItem[]) => Promise<number>
  setHomeBookmarks: (bookmarks: BrowserHomeShortcut[]) => Promise<void>
  setHomeBackground: (background: BrowserHomeBackground) => Promise<void>
  onHomeBackgroundUpdated: (callback: (background: BrowserHomeBackground) => void) => () => void
  getExtensions: () => Promise<BrowserExtensionState>
  stageWebStoreExtension: () => Promise<StagedBrowserExtension>
  stageLocalExtension: (kind: 'folder' | 'crx') => Promise<StagedBrowserExtension | null>
  confirmExtensionInstall: (token: string) => Promise<BrowserExtensionInfo>
  cancelExtensionInstall: (token: string) => Promise<void>
  setExtensionEnabled: (id: string, enabled: boolean) => Promise<BrowserExtensionInfo>
  setExtensionPinned: (id: string, pinned: boolean) => Promise<BrowserExtensionInfo>
  reorderPinnedExtensions: (ids: string[]) => Promise<void>
  getExtensionIcon: (id: string) => Promise<string | null>
  openExtensionMenu: (currentUrl: string, anchor: BrowserBounds) => Promise<void>
  closeExtensionMenu: () => Promise<void>
  openSiteInfoPopover: (tabId: string, anchor: BrowserBounds) => Promise<void>
  closeSiteInfoPopover: () => Promise<void>
  openExtensionManager: () => Promise<void>
  openExtensionPopup: (id: string, anchor: BrowserBounds) => Promise<void>
  openExtensionOptions: (id: string) => Promise<void>
  uninstallExtension: (id: string) => Promise<void>
  navigate: (tabId: string, input: string) => Promise<void>
  home: (tabId: string) => Promise<void>
  historyAction: (tabId: string, action: HistoryAction) => Promise<void>
  setViewport: (bounds: BrowserViewportBounds | null) => Promise<void>
  openWindow: () => Promise<void>
  getWindowState: () => Promise<boolean>
  getBrowserFullscreen: () => Promise<boolean>
  toggleBrowserFullscreen: () => Promise<void>
  minimizeWindow: () => Promise<void>
  toggleMaximizeWindow: () => Promise<void>
  closeWindow: () => Promise<void>
  openDevTools: (tabId: string) => Promise<void>
  zoom: (tabId: string, direction: -1 | 0 | 1) => Promise<void>
  setTabAudioMuted: (tabId: string, muted: boolean) => Promise<void>
  getSiteInfo: (tabId: string) => Promise<SiteInfo>
  setSitePermission: (
    tabId: string,
    permission: SitePermission,
    allowed: boolean
  ) => Promise<SiteInfo>
  clearSiteData: (tabId: string) => Promise<boolean>
  onTabCreated: (callback: (tab: BrowserTab) => void) => () => void
  onTabUpdated: (callback: (tab: BrowserTab) => void) => () => void
  onSiteSecurityUpdated: (callback: (tabId: string) => void) => () => void
  onOrganizationUpdated: (callback: (organization: BrowserOrganization) => void) => () => void
  onTabAudioUpdated: (callback: (state: BrowserTabAudioState) => void) => () => void
  onCinematicLightingUpdated: (
    callback: (tabId: string, state: CinematicLightingState | null) => void
  ) => () => void
  onTabGroupsUpdated: (callback: (groups: TabGroup[]) => void) => () => void
  onPersistenceError: (callback: (message: string) => void) => () => void
  onAutoplayRestoreError: (callback: (message: string) => void) => () => void
  onAutoplayModeUpdated: (callback: (result: AutoplayModeResult) => void) => () => void
  onBrowserImportProgress: (callback: (progress: BrowserImportProgress) => void) => () => void
  onBrowserSettingsUpdated: (callback: () => void) => () => void
  getAppearanceSettings: () => Promise<BrowserAppearanceSettings>
  setAppearanceSettings: (settings: BrowserAppearanceSettings) => Promise<BrowserAppearanceSettings>
  onAppearanceSettingsUpdated: (callback: (settings: BrowserAppearanceSettings) => void) => () => void
  onExtensionInstallProgress: (callback: (progress: ExtensionInstallProgress) => void) => () => void
  onExtensionsUpdated: (callback: (state: BrowserExtensionState) => void) => () => void
  onOpenExtensionManager: (callback: () => void) => () => void
  onDownloadUpdated: (callback: (download: BrowserDownload) => void) => () => void
  onUpdateStateChanged: (callback: (state: BrowserUpdateState) => void) => () => void
  onWindowStateChanged: (callback: (maximized: boolean) => void) => () => void
  onBrowserFullscreenChanged: (callback: (fullscreen: boolean) => void) => () => void
  onPlayerFullscreenChanged: (callback: (fullscreen: boolean) => void) => () => void
}

export interface BrowserSearchSuggestion {
  url: string
  title: string
  visitedAt: string
}

export interface BrowserSettingsAPI
  extends SavedTabGroupsBarSettingsAPI,
    CinematicLightingSettingsAPI {
  copyText: (text: string) => Promise<void>
  getAdBlockStatus: () => Promise<AdBlockStatus>
  getAdBlockSettings: () => Promise<AdBlockSettings>
  setAdBlockSettings: (settings: AdBlockSettings) => Promise<AdBlockSettingsResult>
  onAdBlockStatusUpdated: (callback: (status: AdBlockStatus) => void) => () => void
  getAutoplayMode: () => Promise<AutoplayMode>
  setAutoplayMode: (mode: AutoplayMode) => Promise<AutoplayModeResult>
  onAutoplayModeUpdated: (callback: (result: AutoplayModeResult) => void) => () => void
  detectImportSources: () => Promise<BrowserSource[]>
  getImportProfiles: (browserId: BrowserSourceId) => Promise<BrowserProfile[]>
  previewBrowserImport: (request: BrowserImportRequest) => Promise<BrowserImportPreview>
  importBrowserData: (request: BrowserImportRequest) => Promise<BrowserImportResult>
  onBrowserImportProgress: (callback: (progress: BrowserImportProgress) => void) => () => void
  getAppearanceSettings: () => Promise<BrowserAppearanceSettings>
  setAppearanceSettings: (settings: BrowserAppearanceSettings) => Promise<BrowserAppearanceSettings>
  onAppearanceSettingsUpdated: (callback: (settings: BrowserAppearanceSettings) => void) => () => void
  getSearchSettings: () => Promise<BrowserSearchSettings>
  getHomeUrl: () => Promise<string>
}

export type { ElectronAPI }
