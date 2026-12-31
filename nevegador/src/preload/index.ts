import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AdBlockSettings,
  AdBlockSettingsResult,
  AdBlockStatus,
  AutoplayMode,
  AutoplayModeResult,
  BrowserImportProgress,
  BrowserImportRequest,
  BrowserExtensionState,
  BrowserBounds,
  ExtensionInstallProgress,
  BrowserSourceId,
  BrowserAPI,
  BrowserDownload,
  BrowserTabAudioState,
  BrowserTab,
  BrowserHomeBackground,
  BrowserHomeShortcut,
  BrowserOrganization,
  SavedTabGroupsBarDisplay,
  CinematicLightingRenderer,
  BrowserUpdateState,
  BrowserAppearanceSettings,
  TabGroup,
  BrowserWorkspace,
  BrowserWorkspaceInput,
  BrowserWorkspaceSnapshot,
  ElectronAuthUser,
  ElectronAuthUpdate
} from './types'
import type { CinematicLightingState } from '../shared/cinematic-lighting'

const browser: BrowserAPI = {
  getSavedTabGroupsBarDisplay: () => ipcRenderer.invoke('browser:get-saved-groups-bar-display'),
  setSavedTabGroupsBarDisplay: (display) =>
    ipcRenderer.invoke('browser:set-saved-groups-bar-display', display),
  onSavedTabGroupsBarDisplayUpdated: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      display: SavedTabGroupsBarDisplay
    ): void => callback(display)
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
  getTabs: () => ipcRenderer.invoke('browser:get-tabs'),
  getAuthUser: (): Promise<ElectronAuthUser | null> =>
    ipcRenderer.invoke('browser:get-auth-user'),
  getSuggestions: (query, limit) =>
    ipcRenderer.invoke('browser:get-suggestions', query, limit),
  onAuthChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, update: ElectronAuthUpdate): void =>
      callback(update)
    ipcRenderer.on('home:auth:changed', listener)
    return () => ipcRenderer.removeListener('home:auth:changed', listener)
  },
  getWorkspaces: (): Promise<BrowserWorkspace[]> => ipcRenderer.invoke('browser:get-workspaces'),
  createWorkspace: (workspace: BrowserWorkspaceInput): Promise<BrowserWorkspace> =>
    ipcRenderer.invoke('browser:create-workspace', workspace),
  updateWorkspace: (id: string, workspace: BrowserWorkspaceInput): Promise<BrowserWorkspace> =>
    ipcRenderer.invoke('browser:update-workspace', id, workspace),
  deleteWorkspace: (id: string): Promise<void> =>
    ipcRenderer.invoke('browser:delete-workspace', id),
  switchWorkspace: (id: string, snapshot?: BrowserWorkspaceSnapshot) =>
    ipcRenderer.invoke('browser:switch-workspace', id, snapshot),
  getDownloads: () => ipcRenderer.invoke('browser:get-downloads'),
  getUpdateState: () => ipcRenderer.invoke('browser-update:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('browser-update:check'),
  installUpdate: () => ipcRenderer.invoke('browser-update:install'),
  newTab: () => ipcRenderer.invoke('browser:new-tab'),
  reorderTab: (tabId, beforeTabId, groupId) =>
    ipcRenderer.invoke('browser:reorder-tab', tabId, beforeTabId, groupId),
  transferTab: (tabId, beforeTabId, groupId) =>
    ipcRenderer.invoke('browser:transfer-tab', tabId, beforeTabId, groupId),
  detachTab: (tabId, screenX, screenY) =>
    ipcRenderer.invoke('browser:detach-tab', tabId, screenX, screenY),
  activateTab: (tabId) => ipcRenderer.invoke('browser:activate-tab', tabId),
  closeTab: (tabId) => ipcRenderer.invoke('browser:close-tab', tabId),
  closeOtherTabs: (tabId) => ipcRenderer.invoke('browser:close-other-tabs', tabId),
  duplicateTab: (tabId) => ipcRenderer.invoke('browser:duplicate-tab', tabId),
  createTabGroup: (tabId, title, color) =>
    ipcRenderer.invoke('browser:create-tab-group', tabId, title, color),
  updateTabGroup: (groupId, updates) =>
    ipcRenderer.invoke('browser:update-tab-group', groupId, updates),
  copyText: (text) => ipcRenderer.invoke('browser:copy-text', text),
  getSavedTabGroups: () => ipcRenderer.invoke('browser:get-saved-tab-groups'),
  openSavedTabGroup: (groupId) => ipcRenderer.invoke('browser:open-saved-tab-group', groupId),
  deleteSavedTabGroup: (groupId) => ipcRenderer.invoke('browser:delete-saved-tab-group', groupId),
  onSavedTabGroupsUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('browser:saved-tab-groups-updated', listener)
    return () => ipcRenderer.removeListener('browser:saved-tab-groups-updated', listener)
  },
  removeTabGroup: (groupId) => ipcRenderer.invoke('browser:remove-tab-group', groupId),
  deleteTabGroup: (groupId) => ipcRenderer.invoke('browser:delete-tab-group', groupId),
  moveTabGroupToWindow: (groupId) =>
    ipcRenderer.invoke('browser:move-tab-group-to-window', groupId),
  moveTabToGroup: (tabId, groupId, beforeTabId) =>
    ipcRenderer.invoke('browser:move-tab-to-group', tabId, groupId, beforeTabId),
  reorderTabGroup: (groupId, beforeTabId) =>
    ipcRenderer.invoke('browser:reorder-tab-group', groupId, beforeTabId),
  reorderTabGroups: (groupIds) => ipcRenderer.invoke('browser:reorder-tab-groups', groupIds),
  closeTabGroup: (groupId) => ipcRenderer.invoke('browser:close-tab-group', groupId),
  openTabGroupMenu: (groupId, point) =>
    ipcRenderer.invoke('browser:open-tab-group-menu', groupId, point),
  resizeTabGroupMenu: (height) => ipcRenderer.invoke('browser:resize-tab-group-menu', height),
  closeTabGroupMenu: () => ipcRenderer.invoke('browser:close-tab-group-menu'),
  openWorkspaceMenu: (anchor) => ipcRenderer.invoke('browser:open-workspace-menu', anchor),
  closeWorkspaceMenu: () => ipcRenderer.invoke('browser:close-workspace-menu'),
  resizeWorkspaceMenu: (height) => ipcRenderer.invoke('browser:resize-workspace-menu', height),
  openTabContextMenu: (tabId, point) =>
    ipcRenderer.invoke('browser:open-tab-context-menu', tabId, point),
  closeTabContextMenu: () => ipcRenderer.invoke('browser:close-tab-context-menu'),
  setAutoplayMode: (mode: AutoplayMode) => ipcRenderer.invoke('browser:set-autoplay-mode', mode),
  getAutoplayMode: () => ipcRenderer.invoke('browser:get-autoplay-mode'),
  getAdBlockStatus: (): Promise<AdBlockStatus> => ipcRenderer.invoke('browser:get-adblock-status'),
  setAdBlockSettings: (settings: AdBlockSettings): Promise<AdBlockSettingsResult> =>
    ipcRenderer.invoke('browser:set-adblock-settings', settings),
  onAdBlockStatusUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: AdBlockStatus): void =>
      callback(status)
    ipcRenderer.on('browser:adblock-status-updated', listener)
    return () => ipcRenderer.removeListener('browser:adblock-status-updated', listener)
  },
  detectImportSources: () => ipcRenderer.invoke('browser-import:detect-sources'),
  getImportProfiles: (browserId: BrowserSourceId) =>
    ipcRenderer.invoke('browser-import:get-profiles', browserId),
  previewBrowserImport: (request: BrowserImportRequest) =>
    ipcRenderer.invoke('browser-import:preview', request),
  importBrowserData: (request: BrowserImportRequest) =>
    ipcRenderer.invoke('browser-import:import', request),
  migrateLegacyHistory: (items) => ipcRenderer.invoke('browser-history:migrate-legacy', items),
  importHistory: (items) => ipcRenderer.invoke('browser-history:import', items),
  setHomeBookmarks: (bookmarks: BrowserHomeShortcut[]) =>
    ipcRenderer.invoke('home:set-bookmarks', bookmarks),
  setHomeBackground: (background: BrowserHomeBackground) =>
    ipcRenderer.invoke('home:set-background', background),
  onHomeBackgroundUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, background: BrowserHomeBackground): void =>
      callback(background)
    ipcRenderer.on('home:background-updated', listener)
    return () => ipcRenderer.removeListener('home:background-updated', listener)
  },
  getExtensions: () => ipcRenderer.invoke('extensions:get-all'),
  stageWebStoreExtension: () => ipcRenderer.invoke('extensions:stage-web-store'),
  stageLocalExtension: (kind) => ipcRenderer.invoke('extensions:stage-local', kind),
  confirmExtensionInstall: (token) => ipcRenderer.invoke('extensions:confirm-install', token),
  cancelExtensionInstall: (token) => ipcRenderer.invoke('extensions:cancel-install', token),
  setExtensionEnabled: (id, enabled) => ipcRenderer.invoke('extensions:set-enabled', id, enabled),
  setExtensionPinned: (id, pinned) => ipcRenderer.invoke('extensions:set-pinned', id, pinned),
  reorderPinnedExtensions: (ids) => ipcRenderer.invoke('extensions:reorder-pinned', ids),
  getExtensionIcon: (id) => ipcRenderer.invoke('extensions:get-icon', id),
  openExtensionMenu: (currentUrl, anchor: BrowserBounds) =>
    ipcRenderer.invoke('extensions:open-menu', currentUrl, anchor),
  closeExtensionMenu: () => ipcRenderer.invoke('extensions:close-menu'),
  openSiteInfoPopover: (tabId, anchor: BrowserBounds) =>
    ipcRenderer.invoke('browser:open-site-info-popover', tabId, anchor),
  closeSiteInfoPopover: () => ipcRenderer.invoke('browser:close-site-info-popover'),
  openExtensionManager: () => ipcRenderer.invoke('extensions:open-manager'),
  openExtensionPopup: (id, anchor: BrowserBounds) =>
    ipcRenderer.invoke('extensions:open-popup', id, anchor),
  openExtensionOptions: (id) => ipcRenderer.invoke('extensions:open-options', id),
  uninstallExtension: (id) => ipcRenderer.invoke('extensions:uninstall', id),
  navigate: (tabId, input) => ipcRenderer.invoke('browser:navigate', tabId, input),
  home: (tabId) => ipcRenderer.invoke('browser:home', tabId),
  historyAction: (tabId, action) => ipcRenderer.invoke('browser:history-action', tabId, action),
  setViewport: (bounds) => ipcRenderer.invoke('browser:set-viewport', bounds),
  openWindow: () => ipcRenderer.invoke('browser:open-window'),
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  getBrowserFullscreen: () => ipcRenderer.invoke('window:get-browser-fullscreen'),
  toggleBrowserFullscreen: () => ipcRenderer.invoke('window:toggle-browser-fullscreen'),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  openDevTools: (tabId) => ipcRenderer.invoke('browser:devtools', tabId),
  zoom: (tabId, direction) => ipcRenderer.invoke('browser:zoom', tabId, direction),
  setTabAudioMuted: (tabId, muted) =>
    ipcRenderer.invoke('browser:set-tab-audio-muted', tabId, muted),
  getSiteInfo: (tabId) => ipcRenderer.invoke('browser:get-site-info', tabId),
  setSitePermission: (tabId, permission, allowed) =>
    ipcRenderer.invoke('browser:set-site-permission', tabId, permission, allowed),
  clearSiteData: (tabId) => ipcRenderer.invoke('browser:clear-site-data', tabId),
  onTabCreated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, tab: BrowserTab): void => callback(tab)
    ipcRenderer.on('browser:tab-created', listener)
    return () => ipcRenderer.removeListener('browser:tab-created', listener)
  },
  onDownloadUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, download: BrowserDownload): void =>
      callback(download)
    ipcRenderer.on('browser:download-updated', listener)
    return () => ipcRenderer.removeListener('browser:download-updated', listener)
  },
  onUpdateStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: BrowserUpdateState): void =>
      callback(state)
    ipcRenderer.on('browser-update:state-changed', listener)
    return () => ipcRenderer.removeListener('browser-update:state-changed', listener)
  },
  onWindowStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void =>
      callback(maximized)
    ipcRenderer.on('window:state-changed', listener)
    return () => ipcRenderer.removeListener('window:state-changed', listener)
  },
  onBrowserFullscreenChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, fullscreen: boolean): void =>
      callback(fullscreen)
    ipcRenderer.on('window:browser-fullscreen-changed', listener)
    return () => ipcRenderer.removeListener('window:browser-fullscreen-changed', listener)
  },
  onPlayerFullscreenChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, fullscreen: boolean): void =>
      callback(fullscreen)
    ipcRenderer.on('window:player-fullscreen-changed', listener)
    return () => ipcRenderer.removeListener('window:player-fullscreen-changed', listener)
  },
  onTabUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, tab: BrowserTab): void => callback(tab)
    ipcRenderer.on('browser:tab-updated', listener)
    return () => ipcRenderer.removeListener('browser:tab-updated', listener)
  },
  onSiteSecurityUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, tabId: string): void => callback(tabId)
    ipcRenderer.on('browser:site-security-updated', listener)
    return () => ipcRenderer.removeListener('browser:site-security-updated', listener)
  },
  onOrganizationUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, organization: BrowserOrganization): void =>
      callback(organization)
    ipcRenderer.on('browser:organization-updated', listener)
    return () => ipcRenderer.removeListener('browser:organization-updated', listener)
  },
  onTabAudioUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: BrowserTabAudioState): void =>
      callback(state)
    ipcRenderer.on('browser:tab-audio-updated', listener)
    return () => ipcRenderer.removeListener('browser:tab-audio-updated', listener)
  },
  onCinematicLightingUpdated: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      tabId: string,
      state: CinematicLightingState | null
    ): void => callback(tabId, state)
    ipcRenderer.on('browser:cinematic-lighting-updated', listener)
    return () => ipcRenderer.removeListener('browser:cinematic-lighting-updated', listener)
  },
  onTabGroupsUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, groups: TabGroup[]): void =>
      callback(groups)
    ipcRenderer.on('browser:tab-groups-updated', listener)
    return () => ipcRenderer.removeListener('browser:tab-groups-updated', listener)
  },
  onPersistenceError: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, message: string): void => callback(message)
    ipcRenderer.on('browser:persistence-error', listener)
    return () => ipcRenderer.removeListener('browser:persistence-error', listener)
  },
  onAutoplayRestoreError: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, message: string): void => callback(message)
    ipcRenderer.on('browser:autoplay-restore-error', listener)
    return () => ipcRenderer.removeListener('browser:autoplay-restore-error', listener)
  },
  onAutoplayModeUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, result: AutoplayModeResult): void =>
      callback(result)
    ipcRenderer.on('browser:autoplay-mode-updated', listener)
    return () => ipcRenderer.removeListener('browser:autoplay-mode-updated', listener)
  },
  onBrowserImportProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: BrowserImportProgress): void =>
      callback(progress)
    ipcRenderer.on('browser-import:progress', listener)
    return () => ipcRenderer.removeListener('browser-import:progress', listener)
  },
  onBrowserSettingsUpdated: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('browser:settings-updated', listener)
    return () => ipcRenderer.removeListener('browser:settings-updated', listener)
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
  onExtensionInstallProgress: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: ExtensionInstallProgress
    ): void => callback(progress)
    ipcRenderer.on('extensions:install-progress', listener)
    return () => ipcRenderer.removeListener('extensions:install-progress', listener)
  },
  onExtensionsUpdated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: BrowserExtensionState): void =>
      callback(state)
    ipcRenderer.on('extensions:updated', listener)
    return () => ipcRenderer.removeListener('extensions:updated', listener)
  },
  onOpenExtensionManager: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('extensions:manage-open', listener)
    return () => ipcRenderer.removeListener('extensions:manage-open', listener)
  }
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('electron', electronAPI)
  contextBridge.exposeInMainWorld('browser', browser)
} else {
  Object.assign(window, { electron: electronAPI, browser })
}
