import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  BrowserHistoryAPI,
  BrowserActivityEvent,
  BrowserDevice,
  BrowserDevicePlatform,
  BrowserHomeAPI,
  BrowserHomeShortcut,
  HomePresentationSettings,
  HomeDynamicWallpaperUpdate,
  HomeTabPlaybackActivity,
  BrowserSearchSettings,
  BrowserAppearanceSettings,
  BrowserPersistentWallpaperAPI,
  ElectronAuthUpdate,
  BrowserSettingsAPI,
  CinematicLightingRenderer
} from './types'
import type { CinematicLightingState } from '../shared/cinematic-lighting'
import { isCinematicLightingUrl } from '../shared/cinematic-lighting'

document.addEventListener('fullscreenchange', () => {
  ipcRenderer.send('browser:player-fullscreen-state', document.fullscreenElement !== null)
})

const browserHistory: BrowserHistoryAPI = {
  getListPage: (query, deviceIds) => ipcRenderer.invoke('history:get-list-page', query, deviceIds),
  getTimeline: (deviceId) =>
    ipcRenderer.invoke('history:get-timeline', deviceId) as Promise<{
      deviceId: string
      localDeviceId: string
      localDevicePlatform: BrowserDevicePlatform
      events: BrowserActivityEvent[]
      devices: BrowserDevice[]
      interactionTrackingEnabled: boolean
      syncError?: string
    }>,
  setInteractionTracking: (enabled) =>
    ipcRenderer.invoke('history:set-interaction-tracking', enabled),
  deleteVisits: (ids) => ipcRenderer.invoke('history:delete-visits', ids),
  clear: () => ipcRenderer.invoke('history:clear'),
  open: (url, disposition) => ipcRenderer.invoke('history:open', url, disposition),
  copyUrl: (url) => ipcRenderer.invoke('history:copy-url', url),
  copyText: (text) => ipcRenderer.invoke('history:copy-text', text),
  onUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('history:updated', listener)
    return () => ipcRenderer.removeListener('history:updated', listener)
  }
}

const browserHome: BrowserHomeAPI = {
  navigate: (input) => ipcRenderer.invoke('home:navigate', input),
  getSavedTabGroupsBarDisplay: () => ipcRenderer.invoke('browser:get-saved-groups-bar-display'),
  setSavedTabGroupsBarDisplay: (display) =>
    ipcRenderer.invoke('browser:set-saved-groups-bar-display', display),
  onSavedTabGroupsBarDisplayUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, display: 'home' | 'all'): void =>
      callback(display)
    ipcRenderer.on('browser:saved-groups-bar-display-updated', listener)
    return () => ipcRenderer.removeListener('browser:saved-groups-bar-display-updated', listener)
  },
  getSavedTabGroups: () => ipcRenderer.invoke('home:get-saved-tab-groups'),
  openSavedTabGroup: (groupId) => ipcRenderer.invoke('home:open-saved-tab-group', groupId),
  deleteSavedTabGroup: (groupId) => ipcRenderer.invoke('home:delete-saved-tab-group', groupId),
  onSavedTabGroupsUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('home:saved-tab-groups-updated', listener)
    return () => ipcRenderer.removeListener('home:saved-tab-groups-updated', listener)
  },
  getAuthUser: () => ipcRenderer.invoke('home:auth:get-user'),
  getSuggestions: (query, limit) =>
    ipcRenderer.invoke('home:get-suggestions', query, limit),
  signIn: (email, password) => ipcRenderer.invoke('home:auth:sign-in', email, password),
  register: (username, email, password, terms) =>
    ipcRenderer.invoke('home:auth:register', username, email, password, terms),
  verifyEmailCode: (email, code) => ipcRenderer.invoke('home:auth:verify-email-code', email, code),
  resendVerification: (email) => ipcRenderer.invoke('home:auth:resend-verification', email),
  beginGoogleSignIn: () => ipcRenderer.invoke('home:auth:google'),
  signOut: () => ipcRenderer.invoke('home:auth:sign-out'),
  onAuthChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, update: ElectronAuthUpdate): void =>
      callback(update)
    ipcRenderer.on('home:auth:changed', listener)
    return () => ipcRenderer.removeListener('home:auth:changed', listener)
  },
  getSearchSettings: () => ipcRenderer.invoke('home:get-search-settings'),
  setDefaultSearchEngine: (engineId) =>
    ipcRenderer.invoke('home:set-default-search-engine', engineId),
  onSearchSettingsUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: BrowserSearchSettings): void =>
      callback(settings)
    ipcRenderer.on('home:search-settings-updated', listener)
    return () => ipcRenderer.removeListener('home:search-settings-updated', listener)
  },
  getBookmarks: () => ipcRenderer.invoke('home:get-bookmarks'),
  onBookmarksUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, bookmarks: BrowserHomeShortcut[]): void =>
      callback(bookmarks)
    ipcRenderer.on('home:bookmarks-updated', listener)
    return () => ipcRenderer.removeListener('home:bookmarks-updated', listener)
  },
  getBackground: () => ipcRenderer.invoke('home:get-background'),
  getPresentations: () => ipcRenderer.invoke('home-presentations:get-state'),
  onPresentationsUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('home-presentations:updated', listener)
    return () => ipcRenderer.removeListener('home-presentations:updated', listener)
  },
  getTabPlaybackActivity: () => ipcRenderer.invoke('home:get-tab-playback-activity'),
  onTabPlaybackActivityChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, activity: HomeTabPlaybackActivity): void =>
      callback(activity)
    ipcRenderer.on('home:tab-playback-activity', listener)
    return () => ipcRenderer.removeListener('home:tab-playback-activity', listener)
  },
  reportWallpaperPlayback: (wallpaperId, positionSeconds, slideIndex, activationId) =>
    ipcRenderer.invoke(
      'home:report-wallpaper-playback',
      wallpaperId,
      positionSeconds,
      slideIndex,
      activationId
    ),
  choosePresentationFolder: () => ipcRenderer.invoke('home-presentations:choose-folder'),
  refreshPresentationFolder: () => ipcRenderer.invoke('home-presentations:refresh-folder'),
  createPresentationCollection: (name, description) =>
    ipcRenderer.invoke('home-presentations:create-collection', name, description),
  updatePresentationCollection: (id, name, description) =>
    ipcRenderer.invoke('home-presentations:update-collection', id, name, description),
  deletePresentationCollection: (id) =>
    ipcRenderer.invoke('home-presentations:delete-collection', id),
  addPresentationImages: (collectionId) =>
    ipcRenderer.invoke('home-presentations:add-images', collectionId),
  removePresentationImage: (collectionId, imageId) =>
    ipcRenderer.invoke('home-presentations:remove-image', collectionId, imageId),
  reorderPresentationImages: (collectionId, imageIds) =>
    ipcRenderer.invoke('home-presentations:reorder-images', collectionId, imageIds),
  setPresentationSettings: (settings: HomePresentationSettings) =>
    ipcRenderer.invoke('home-presentations:set-settings', settings),
  getPresentationImage: (source, imageId, collectionId, thumbnail) =>
    ipcRenderer.invoke('home-presentations:get-image', source, imageId, collectionId, thumbnail),
  addDynamicWallpapers: (paths) => ipcRenderer.invoke('home-wallpapers:add-files', paths),
  chooseDynamicWallpaperFiles: () => ipcRenderer.invoke('home-wallpapers:choose-files'),
  addDroppedDynamicWallpapers: (files) =>
    ipcRenderer.invoke(
      'home-wallpapers:add-files',
      files.map((file) => webUtils.getPathForFile(file))
    ),
  addRemoteWallpaper: (url, name) => ipcRenderer.invoke('home-wallpapers:add-remote', url, name),
  addPresentationWallpaper: (source, collectionId) =>
    ipcRenderer.invoke('home-wallpapers:add-presentation', source, collectionId),
  removeDynamicWallpaper: (id) => ipcRenderer.invoke('home-wallpapers:remove', id),
  setActiveDynamicWallpaper: (id) => ipcRenderer.invoke('home-wallpapers:set-active', id),
  updateDynamicWallpaper: (id, updates: HomeDynamicWallpaperUpdate) =>
    ipcRenderer.invoke('home-wallpapers:update', id, updates),
  getDynamicWallpaperAsset: (id, thumbnail) =>
    ipcRenderer.invoke('home-wallpapers:get-asset', id, thumbnail),
  onDynamicWallpaperError: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, message: string): void => callback(message)
    ipcRenderer.on('home-wallpapers:error', listener)
    return () => ipcRenderer.removeListener('home-wallpapers:error', listener)
  }
}

const browserSettings: BrowserSettingsAPI = {
  getSavedTabGroupsBarDisplay: () => ipcRenderer.invoke('browser:get-saved-groups-bar-display'),
  setSavedTabGroupsBarDisplay: (display) =>
    ipcRenderer.invoke('browser:set-saved-groups-bar-display', display),
  onSavedTabGroupsBarDisplayUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, display: 'home' | 'all'): void =>
      callback(display)
    ipcRenderer.on('browser:saved-groups-bar-display-updated', listener)
    return () => ipcRenderer.removeListener('browser:saved-groups-bar-display-updated', listener)
  },
  getCinematicLightingRenderer: () =>
    ipcRenderer.invoke('browser:get-cinematic-lighting-renderer'),
  setCinematicLightingRenderer: (renderer: CinematicLightingRenderer) =>
    ipcRenderer.invoke('browser:set-cinematic-lighting-renderer', renderer),
  onCinematicLightingRendererUpdated: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      renderer: CinematicLightingRenderer
    ): void => callback(renderer)
    ipcRenderer.on('browser:cinematic-lighting-renderer-updated', listener)
    return () => ipcRenderer.removeListener('browser:cinematic-lighting-renderer-updated', listener)
  },
  copyText: (text) => ipcRenderer.invoke('browser:copy-text', text),
  getAdBlockStatus: () => ipcRenderer.invoke('browser:get-adblock-status'),
  getAdBlockSettings: () => ipcRenderer.invoke('browser:get-adblock-settings'),
  setAdBlockSettings: (settings) => ipcRenderer.invoke('browser:set-adblock-settings', settings),
  onAdBlockStatusUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status) => callback(status)
    ipcRenderer.on('browser:adblock-status-updated', listener)
    return () => ipcRenderer.removeListener('browser:adblock-status-updated', listener)
  },
  getAutoplayMode: () => ipcRenderer.invoke('browser:get-autoplay-mode'),
  setAutoplayMode: (mode) => ipcRenderer.invoke('browser:set-autoplay-mode', mode),
  onAutoplayModeUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, result) => callback(result)
    ipcRenderer.on('browser:autoplay-mode-updated', listener)
    return () => ipcRenderer.removeListener('browser:autoplay-mode-updated', listener)
  },
  detectImportSources: () => ipcRenderer.invoke('browser-import:detect-sources'),
  getImportProfiles: (browserId) => ipcRenderer.invoke('browser-import:get-profiles', browserId),
  previewBrowserImport: (request) => ipcRenderer.invoke('browser-import:preview', request),
  importBrowserData: (request) => ipcRenderer.invoke('browser-import:import', request),
  onBrowserImportProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress) => callback(progress)
    ipcRenderer.on('browser-import:progress', listener)
    return () => ipcRenderer.removeListener('browser-import:progress', listener)
  },
  getAppearanceSettings: () => ipcRenderer.invoke('browser:get-appearance-settings'),
  setAppearanceSettings: (settings: BrowserAppearanceSettings) =>
    ipcRenderer.invoke('browser:set-appearance-settings', settings),
  onAppearanceSettingsUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: BrowserAppearanceSettings) =>
      callback(settings)
    ipcRenderer.on('browser:appearance-settings-updated', listener)
    return () => ipcRenderer.removeListener('browser:appearance-settings-updated', listener)
  },
  getSearchSettings: () => ipcRenderer.invoke('browser:get-search-settings'),
  getHomeUrl: () => ipcRenderer.invoke('browser:get-home-url')
}

const browserPersistentWallpaper: BrowserPersistentWallpaperAPI = {
  getPresentations: () => ipcRenderer.invoke('persistent-wallpaper:get-presentations'),
  onPresentationsUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('persistent-wallpaper:presentations-updated', listener)
    return () => ipcRenderer.removeListener('persistent-wallpaper:presentations-updated', listener)
  },
  getPlaybackActivity: () => ipcRenderer.invoke('persistent-wallpaper:get-activity'),
  onPlaybackActivityChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, activity: HomeTabPlaybackActivity): void =>
      callback(activity)
    ipcRenderer.on('persistent-wallpaper:activity', listener)
    return () => ipcRenderer.removeListener('persistent-wallpaper:activity', listener)
  },
  reportError: (message) => ipcRenderer.invoke('persistent-wallpaper:report-error', message)
}

const currentUrl = new URL(window.location.href)
const isCinematicLightingSite = window.top === window && isCinematicLightingUrl(currentUrl.href)
const browserCinematicLighting = {
  setState: (state: CinematicLightingState | null): void =>
    ipcRenderer.send('browser:cinematic-lighting', state)
}
const isPersistentWallpaperPlayerPage =
  window.top === window &&
  currentUrl.protocol === 'navegador:' &&
  currentUrl.hostname === 'home' &&
  (currentUrl.pathname === '' || currentUrl.pathname === '/') &&
  currentUrl.search === '?persistent-wallpaper-player=1' &&
  !currentUrl.hash
const isTopLevelInternalPage =
  window.top === window &&
  currentUrl.protocol === 'navegador:' &&
  (currentUrl.hostname === 'history' ||
    currentUrl.hostname === 'home' ||
    currentUrl.hostname === 'settings') &&
  (currentUrl.pathname === '' || currentUrl.pathname === '/') &&
  !currentUrl.search &&
  !currentUrl.hash

if (isCinematicLightingSite && process.contextIsolated) {
  contextBridge.exposeInMainWorld('browserCinematicLighting', browserCinematicLighting)
} else if (isCinematicLightingSite) {
  Object.assign(window, { browserCinematicLighting })
} else if (isPersistentWallpaperPlayerPage && process.contextIsolated) {
  contextBridge.exposeInMainWorld('browserPersistentWallpaper', browserPersistentWallpaper)
} else if (isPersistentWallpaperPlayerPage) {
  Object.assign(window, { browserPersistentWallpaper })
} else if (isTopLevelInternalPage && process.contextIsolated) {
  if (currentUrl.hostname === 'history') {
    contextBridge.exposeInMainWorld('browserHistory', browserHistory)
  } else if (currentUrl.hostname === 'settings') {
    contextBridge.exposeInMainWorld('browserSettings', browserSettings)
  } else {
    contextBridge.exposeInMainWorld('browserHome', browserHome)
  }
} else if (isTopLevelInternalPage) {
  Object.assign(
    window,
    currentUrl.hostname === 'history'
      ? { browserHistory }
      : currentUrl.hostname === 'settings'
        ? { browserSettings }
        : { browserHome }
  )
}
