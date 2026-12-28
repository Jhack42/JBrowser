import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type {
  AdBlockSettings,
  AdBlockStatus,
  BrowserDownload,
  BrowserImportResult,
  BrowserOrganization,
  BrowserTab,
  AutoplayMode,
  BrowserUpdateState,
  SavedTabGroupsBarDisplay,
  TabGroup,
  BrowserWorkspace,
  BrowserWorkspaceInput,
  BrowserWorkspaceSnapshot
} from '../../preload/types'
import BrowserViewport, { type BookmarkItem } from './components/browser/BrowserViewport'
import SavedTabGroupsBar from './components/browser/SavedTabGroupsBar'
import {
  APPEARANCE_SETTINGS_STORAGE_KEY,
  DEFAULT_APPEARANCE_SETTINGS,
  getAppearanceCssVariables,
  normalizeAppearanceSettings,
  readAppearanceSettings,
  type BrowserAppearanceSettings
} from './components/browser/appearance-settings'
import NavigationBar from './components/browser/NavigationBar'
import TabBar from './components/browser/TabBar'
import { updateService } from './services/update-service'

const BOOKMARKS_KEY = 'navegador.bookmarks'
const HISTORY_KEY = 'navegador.history'
const IMPORTED_HISTORY_KEY = 'navegador.imported-history'
const TOTAL_HISTORY_LIMIT = 20_000
const HISTORY_MIGRATION_KEY = 'navegador.history-migrated'
const HOME_BACKGROUND_KEY = 'navegador.background'
const WORKSPACE_SNAPSHOT_KEY = 'navegador.workspace-snapshot'

function workspaceSnapshotKey(userId: number, workspaceId: string, contextId: string): string {
  return `${WORKSPACE_SNAPSHOT_KEY}:${userId}:${contextId}:${workspaceId}`
}

function readWorkspaceSnapshot(
  userId: number,
  workspaceId: string,
  contextId: string
): BrowserWorkspaceSnapshot | undefined {
  try {
    const stored = localStorage.getItem(workspaceSnapshotKey(userId, workspaceId, contextId))
    if (!stored) return undefined
    const parsed: unknown = JSON.parse(stored)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('tabs' in parsed) ||
      !Array.isArray(parsed.tabs) ||
      !('groups' in parsed) ||
      !Array.isArray(parsed.groups) ||
      !('activeTabId' in parsed) ||
      typeof parsed.activeTabId !== 'string'
    ) {
      return undefined
    }
    return parsed as BrowserWorkspaceSnapshot
  } catch (error) {
    console.error('No se pudo leer el estado local del espacio:', error)
    return undefined
  }
}

function storeWorkspaceSnapshot(
  userId: number,
  workspaceId: string,
  contextId: string,
  snapshot: BrowserWorkspaceSnapshot
): void {
  try {
    localStorage.setItem(
      workspaceSnapshotKey(userId, workspaceId, contextId),
      JSON.stringify(snapshot)
    )
  } catch (error) {
    console.error('No se pudo guardar el estado local del espacio:', error)
    throw new Error('No se pudieron guardar las pestañas de este espacio.', { cause: error })
  }
}

function readItems(key: string): BookmarkItem[] {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is BookmarkItem =>
        typeof item === 'object' &&
        item !== null &&
        'title' in item &&
        typeof item.title === 'string' &&
        'url' in item &&
        typeof item.url === 'string' &&
        (!('folderPath' in item) || typeof item.folderPath === 'string') &&
        (!('lastVisited' in item) || typeof item.lastVisited === 'number')
    )
  } catch (error) {
    console.error(`No se pudo leer ${key}:`, error)
    return []
  }
}

function mergeHistory(live: BookmarkItem[], imported: BookmarkItem[]): BookmarkItem[] {
  const entries = new Map<string, BookmarkItem>()
  for (const item of [...live, ...imported]) {
    if (!entries.has(item.url)) entries.set(item.url, item)
  }
  return [...entries.values()].sort(
    (left, right) => (right.lastVisited ?? 0) - (left.lastVisited ?? 0)
  )
}

function App(): React.JSX.Element {
  const [tabs, setTabs] = useState<BrowserTab[]>([])
  const [groups, setGroups] = useState<TabGroup[]>([])
  const [activeTabId, setActiveTabId] = useState('')
  const [internalPage, setInternalPage] = useState<string | null>(null)
  const [storeInstallRequest, setStoreInstallRequest] = useState(0)
  const [autoplayMode, setAutoplayMode] = useState<AutoplayMode>('require-interaction')
  const [pendingAutoplayMode, setPendingAutoplayMode] = useState<AutoplayMode | null>(null)
  const [autoplayApplying, setAutoplayApplying] = useState(false)
  const [autoplayNotice, setAutoplayNotice] = useState('')
  const [adBlockSettings, setAdBlockSettings] = useState<AdBlockSettings>({
    network: true,
    cosmetic: true,
    advanced: true
  })
  const [adBlockStatus, setAdBlockStatus] = useState<AdBlockStatus>({ state: 'loading' })
  const [adBlockNotice, setAdBlockNotice] = useState('')
  const [adBlockApplying, setAdBlockApplying] = useState(false)
  const [searchEngineName, setSearchEngineName] = useState('Google')
  const [homeUrl, setHomeUrl] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const [browserFullscreen, setBrowserFullscreen] = useState(false)
  const [playerFullscreen, setPlayerFullscreen] = useState(false)
  const [savedGroupsBarDisplay, setSavedGroupsBarDisplay] =
    useState<SavedTabGroupsBarDisplay>('home')
  const [appearanceSettings, setAppearanceSettings] =
    useState<BrowserAppearanceSettings>(readAppearanceSettings)
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => readItems(BOOKMARKS_KEY))
  const [downloads, setDownloads] = useState<BrowserDownload[]>([])
  const [updateState, setUpdateState] = useState<BrowserUpdateState | null>(null)
  const [updateActionError, setUpdateActionError] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [workspaces, setWorkspaces] = useState<BrowserWorkspace[]>([])
  const [activeWorkspace, setActiveWorkspace] = useState<BrowserWorkspace | null>(null)
  const [workspaceUserId, setWorkspaceUserId] = useState<number | null>(null)
  const [workspaceContextId, setWorkspaceContextId] = useState('')
  const [workspaceBusy, setWorkspaceBusy] = useState(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const activeTab = useMemo(() => tabs.find((tab) => tab.id === activeTabId), [tabs, activeTabId])
  const viewportOverlay = Boolean(internalPage && activeTab?.url && !menuOpen)
  const activeTabIsHome = activeTab?.url === 'navegador://home'

  useEffect(() => {
    if (!workspaceUserId || !activeWorkspace) return
    void Promise.resolve()
      .then(() =>
        storeWorkspaceSnapshot(workspaceUserId, activeWorkspace.id, workspaceContextId, {
          tabs,
          groups,
          activeTabId
        })
      )
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudieron guardar las pestañas.'
        )
      )
  }, [activeTabId, activeWorkspace, groups, tabs, workspaceContextId, workspaceUserId])

  useLayoutEffect(() => {
    document.body.classList.toggle('browser-viewport-overlay', viewportOverlay)
    return () => document.body.classList.remove('browser-viewport-overlay')
  }, [viewportOverlay])

  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      '--accent',
      activeWorkspace?.color ?? '#9ab4ff'
    )
    return () => {
      document.documentElement.style.removeProperty('--accent')
    }
  }, [activeWorkspace?.color])

  const runBrowserAction = useCallback(
    (action: Promise<unknown>, fallbackMessage: string): void => {
      void action.catch((error: unknown) => {
        setErrorMessage(error instanceof Error ? error.message : fallbackMessage)
      })
    },
    []
  )

  const updateAppearanceSettings = useCallback((settings: BrowserAppearanceSettings): void => {
    setAppearanceSettings(settings)
    try {
      localStorage.setItem(APPEARANCE_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch (error) {
      console.error('No se pudieron guardar las preferencias de apariencia:', error)
      setErrorMessage('No se pudieron guardar las preferencias de apariencia.')
    }
  }, [])

  useEffect(() => {
    let active = true
    const unsubscribe = window.browser.onSavedTabGroupsBarDisplayUpdated(setSavedGroupsBarDisplay)
    void window.browser
      .getSavedTabGroupsBarDisplay()
      .then((display) => {
        if (active) setSavedGroupsBarDisplay(display)
      })
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'No se pudo cargar la configuración de los grupos guardados.'
        )
      )
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    const handleStorage = (event: StorageEvent): void => {
      if (event.key !== APPEARANCE_SETTINGS_STORAGE_KEY) return
      if (event.newValue === null) {
        setAppearanceSettings(DEFAULT_APPEARANCE_SETTINGS)
        return
      }
      try {
        const storedSettings: unknown = JSON.parse(event.newValue)
        setAppearanceSettings(normalizeAppearanceSettings(storedSettings))
      } catch (error) {
        console.error('No se pudieron sincronizar las preferencias de apariencia:', error)
        setErrorMessage('No se pudieron sincronizar las preferencias de apariencia.')
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const checkForUpdates = useCallback((): void => {
    setUpdateActionError('')
    void updateService
      .check()
      .then(setUpdateState)
      .catch((error: unknown) =>
        setUpdateActionError(
          error instanceof Error ? error.message : 'No se pudieron buscar actualizaciones.'
        )
      )
  }, [])

  const installUpdate = useCallback((): void => {
    setUpdateActionError('')
    void updateService
      .install()
      .catch((error: unknown) =>
        setUpdateActionError(
          error instanceof Error ? error.message : 'No se pudo instalar la actualización.'
        )
      )
  }, [])

  useEffect(() => {
    const unsubscribe = updateService.subscribe(setUpdateState)
    void updateService
      .getState()
      .then(setUpdateState)
      .catch((error: unknown) =>
        setUpdateActionError(
          error instanceof Error ? error.message : 'No se pudo consultar el actualizador.'
        )
      )
    return unsubscribe
  }, [])

  useEffect(() => {
    if (localStorage.getItem(HISTORY_MIGRATION_KEY) === 'true') return
    const legacyHistory = mergeHistory(readItems(HISTORY_KEY), readItems(IMPORTED_HISTORY_KEY)).map(
      ({ title, url, lastVisited }) => ({ title, url, lastVisited })
    )
    void window.browser
      .migrateLegacyHistory(legacyHistory)
      .then(() => {
        try {
          localStorage.setItem(HISTORY_MIGRATION_KEY, 'true')
        } catch (error) {
          console.error('No se pudo guardar el estado de migración del historial:', error)
        }
      })
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudo migrar el historial anterior.'
        )
      )
  }, [])

  useEffect(() => {
    runBrowserAction(
      window.browser.setHomeBookmarks(
        bookmarks
          .filter(({ url }) => /^https?:\/\//i.test(url))
          .map(({ title, url }) => ({ title, url }))
      ),
      'No se pudieron sincronizar los accesos directos de la página principal.'
    )
  }, [bookmarks, runBrowserAction])

  useEffect(() => {
    const unsubscribe = window.browser.onHomeBackgroundUpdated((background) => {
      try {
        localStorage.setItem(HOME_BACKGROUND_KEY, background)
      } catch (error) {
        console.error('No se pudo guardar el fondo de la página principal:', error)
        setErrorMessage('No se pudo guardar el fondo de la página principal.')
      }
    })
    const savedBackground = localStorage.getItem(HOME_BACKGROUND_KEY)
    if (savedBackground === 'blue' || savedBackground === 'violet' || savedBackground === 'green') {
      runBrowserAction(
        window.browser.setHomeBackground(savedBackground),
        'No se pudo restaurar el fondo de la página principal.'
      )
    }

    return unsubscribe
  }, [runBrowserAction])

  const updateTab = useCallback((nextTab: BrowserTab) => {
    setTabs((current) => {
      const exists = current.some((tab) => tab.id === nextTab.id)
      return exists
        ? current.map((tab) => (tab.id === nextTab.id ? nextTab : tab))
        : [...current, nextTab]
    })
  }, [])

  const saveImportedData = useCallback(async (result: BrowserImportResult): Promise<void> => {
    const previousBookmarks = localStorage.getItem(BOOKMARKS_KEY)
    const previousImportedHistory = localStorage.getItem(IMPORTED_HISTORY_KEY)
    const bookmarkMap = new Map(readItems(BOOKMARKS_KEY).map((item) => [item.url, item]))
    for (const bookmark of result.bookmarks) {
      if (!bookmarkMap.has(bookmark.url)) bookmarkMap.set(bookmark.url, bookmark)
    }
    const nextBookmarks = [...bookmarkMap.values()]
    const importedHistoryMap = new Map(
      readItems(IMPORTED_HISTORY_KEY).map((item) => [item.url, item])
    )
    const historyToPersist: typeof result.history = []
    for (const item of result.history) {
      if (!importedHistoryMap.has(item.url)) {
        importedHistoryMap.set(item.url, item)
        historyToPersist.push(item)
      }
    }
    const nextImportedHistory = [...importedHistoryMap.values()]
      .sort((left, right) => (right.lastVisited ?? 0) - (left.lastVisited ?? 0))
      .slice(0, TOTAL_HISTORY_LIMIT)
    const nextBookmarksJson = JSON.stringify(nextBookmarks)
    const nextImportedHistoryJson = JSON.stringify(nextImportedHistory)
    const shouldSaveBookmarks =
      result.bookmarks.length > 0 && nextBookmarksJson !== previousBookmarks
    const shouldSaveHistory =
      result.history.length > 0 && nextImportedHistoryJson !== previousImportedHistory

    try {
      if (historyToPersist.length) await window.browser.importHistory(historyToPersist)
      if (shouldSaveBookmarks) localStorage.setItem(BOOKMARKS_KEY, nextBookmarksJson)
      if (shouldSaveHistory) localStorage.setItem(IMPORTED_HISTORY_KEY, nextImportedHistoryJson)
    } catch (error) {
      try {
        if (shouldSaveBookmarks) {
          if (previousBookmarks === null) localStorage.removeItem(BOOKMARKS_KEY)
          else localStorage.setItem(BOOKMARKS_KEY, previousBookmarks)
        }
        if (shouldSaveHistory) {
          if (previousImportedHistory === null) localStorage.removeItem(IMPORTED_HISTORY_KEY)
          else localStorage.setItem(IMPORTED_HISTORY_KEY, previousImportedHistory)
        }
      } catch (rollbackError) {
        console.error('No se pudo revertir la importación parcial de datos:', rollbackError)
      }
      throw new Error(
        `No se pudieron guardar los marcadores y el historial importados: ${error instanceof Error ? error.message : 'almacenamiento no disponible'}`,
        { cause: error }
      )
    }

    setBookmarks(nextBookmarks)
    const defaultEngine = result.searchEngines.find((engine) => engine.isDefault)
    if (defaultEngine) setSearchEngineName(defaultEngine.name)
    if (result.homeUrl || result.homeUrlIsNewTab) setHomeUrl(result.homeUrl ?? '')
  }, [])

  const updateDownload = useCallback((nextDownload: BrowserDownload) => {
    setDownloads((current) =>
      current.some((download) => download.id === nextDownload.id)
        ? current.map((download) => (download.id === nextDownload.id ? nextDownload : download))
        : [nextDownload, ...current]
    )
  }, [])

  const applyOrganization = useCallback((organization: BrowserOrganization): void => {
    setTabs(organization.tabs)
    setGroups(organization.groups)
    setActiveTabId(organization.activeTabId)
    setWorkspaceContextId(organization.workspaceContextId)
    setAdBlockSettings(organization.adBlockSettings)
    setSearchEngineName(
      organization.searchEngines.find((engine) => engine.id === organization.defaultSearchEngineId)
        ?.name ?? 'Google'
    )
    setHomeUrl(organization.homeUrl)
  }, [])

  const runOrganizationAction = useCallback(
    async (action: Promise<BrowserOrganization>): Promise<BrowserOrganization | undefined> => {
      try {
        const organization = await action
        applyOrganization(organization)
        setErrorMessage('')
        const activeTab = organization.tabs.find((tab) => tab.id === organization.activeTabId)
        if (activeTab?.url) {
          try {
            await window.browser.activateTab(activeTab.id)
          } catch (error) {
            setErrorMessage(
              error instanceof Error ? error.message : 'No se pudo activar la pestaña seleccionada.'
            )
          }
        }
        return organization
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'No se pudo actualizar la organización de pestañas.'
        )
        return undefined
      }
    },
    [applyOrganization]
  )

  const selectWorkspace = useCallback(
    async (workspace: BrowserWorkspace): Promise<void> => {
      if (workspaceBusy || !workspaceUserId) return
      setWorkspaceBusy(true)
      try {
        if (activeWorkspace) {
          storeWorkspaceSnapshot(workspaceUserId, activeWorkspace.id, workspaceContextId, {
            tabs,
            groups,
            activeTabId
          })
        }
        const snapshot = readWorkspaceSnapshot(
          workspaceUserId,
          workspace.id,
          workspaceContextId
        )
        const organization = await window.browser.switchWorkspace(workspace.id, snapshot)
        applyOrganization(organization)
        setActiveWorkspace(workspace)
        setErrorMessage('')
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'No se pudo cambiar de espacio.')
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [
      activeTabId,
      activeWorkspace,
      applyOrganization,
      groups,
      tabs,
      workspaceBusy,
      workspaceContextId,
      workspaceUserId
    ]
  )

  const createWorkspace = useCallback(
    async (input: BrowserWorkspaceInput): Promise<void> => {
      if (workspaceBusy) return
      setWorkspaceBusy(true)
      try {
        const created = await window.browser.createWorkspace(input)
        const nextWorkspaces = await window.browser.getWorkspaces()
        setWorkspaces(nextWorkspaces)
        if (workspaceUserId && activeWorkspace) {
          storeWorkspaceSnapshot(workspaceUserId, activeWorkspace.id, workspaceContextId, {
            tabs,
            groups,
            activeTabId
          })
        }
        const organization = await window.browser.switchWorkspace(created.id)
        applyOrganization(organization)
        setActiveWorkspace(created)
        setErrorMessage('')
      } catch (error) {
        throw new Error(
          error instanceof Error ? error.message : 'No se pudo crear el espacio.',
          { cause: error }
        )
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [
      activeTabId,
      activeWorkspace,
      applyOrganization,
      groups,
      tabs,
      workspaceBusy,
      workspaceContextId,
      workspaceUserId
    ]
  )

  const updateWorkspace = useCallback(
    async (id: string, input: BrowserWorkspaceInput): Promise<void> => {
      if (workspaceBusy) return
      setWorkspaceBusy(true)
      try {
        const updated = await window.browser.updateWorkspace(id, input)
        setWorkspaces((current) =>
          current.map((workspace) => (workspace.id === updated.id ? updated : workspace))
        )
        setActiveWorkspace((current) => (current?.id === updated.id ? updated : current))
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [workspaceBusy]
  )

  const deleteWorkspace = useCallback(
    async (workspace: BrowserWorkspace): Promise<void> => {
      if (workspaceBusy || workspace.isDefault) return
      if (!window.confirm(`¿Eliminar el espacio "${workspace.name}" y sus pestañas guardadas?`)) {
        return
      }
      setWorkspaceBusy(true)
      try {
        if (activeWorkspace?.id === workspace.id) {
          const fallback = workspaces.find((candidate) => candidate.isDefault)
          if (!fallback) throw new Error('No se encontró el espacio predeterminado de la cuenta.')
          if (workspaceUserId) {
            storeWorkspaceSnapshot(workspaceUserId, workspace.id, workspaceContextId, {
              tabs,
              groups,
              activeTabId
            })
          }
          const organization = await window.browser.switchWorkspace(
            fallback.id,
            workspaceUserId
              ? readWorkspaceSnapshot(workspaceUserId, fallback.id, workspaceContextId)
              : undefined
          )
          applyOrganization(organization)
          setActiveWorkspace(fallback)
        }
        await window.browser.deleteWorkspace(workspace.id)
        setWorkspaces(await window.browser.getWorkspaces())
        if (workspaceUserId) {
          localStorage.removeItem(
            workspaceSnapshotKey(workspaceUserId, workspace.id, workspaceContextId)
          )
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'No se pudo eliminar el espacio.')
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [
      activeTabId,
      activeWorkspace,
      applyOrganization,
      groups,
      tabs,
      workspaces,
      workspaceBusy,
      workspaceContextId,
      workspaceUserId
    ]
  )

  useEffect(() => {
    let active = true
    const activateUserWorkspaces = async (
      userId: number,
      organization: BrowserOrganization
    ): Promise<void> => {
      try {
        const accountWorkspaces = await window.browser.getWorkspaces()
        if (!active) return
        const selectedWorkspace =
          accountWorkspaces.find((workspace) => workspace.id === organization.workspaceId) ??
          accountWorkspaces.find((workspace) => workspace.isDefault) ??
          accountWorkspaces[0]
        setWorkspaceUserId(userId)
        setWorkspaces(accountWorkspaces)
        if (!selectedWorkspace) {
          applyOrganization(organization)
          return
        }
        let currentOrganization = organization
        if (organization.workspaceId !== selectedWorkspace.id) {
          const localSnapshot = readWorkspaceSnapshot(
            userId,
            selectedWorkspace.id,
            organization.workspaceContextId
          )
          const snapshot =
            localSnapshot ??
            (organization.workspaceId === null
              ? {
                  tabs: organization.tabs,
                  groups: organization.groups,
                  activeTabId: organization.activeTabId
                }
              : undefined)
          currentOrganization = await window.browser.switchWorkspace(
            selectedWorkspace.id,
            snapshot
          )
        }
        if (!active) return
        setActiveWorkspace(selectedWorkspace)
        applyOrganization(currentOrganization)
        setAutoplayMode(currentOrganization.autoplayMode)
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'No se pudieron cargar los espacios.'
          )
          applyOrganization(organization)
        }
      }
    }

    const removeCreatedListener = window.browser.onTabCreated(updateTab)
    const removeUpdatedListener = window.browser.onTabUpdated(updateTab)
    const removeOrganizationListener = window.browser.onOrganizationUpdated(applyOrganization)
    const removeAudioListener = window.browser.onTabAudioUpdated((audioState) => {
      setTabs((current) =>
        current.map((tab) =>
          tab.id === audioState.tabId
            ? {
                ...tab,
                audioPlaying: audioState.audioPlaying,
                audioMuted: audioState.audioMuted
              }
            : tab
        )
      )
    })
    const removeDownloadListener = window.browser.onDownloadUpdated(updateDownload)
    const removeWindowStateListener = window.browser.onWindowStateChanged(setMaximized)
    const removeBrowserFullscreenListener =
      window.browser.onBrowserFullscreenChanged(setBrowserFullscreen)
    const removePlayerFullscreenListener =
      window.browser.onPlayerFullscreenChanged(setPlayerFullscreen)
    const removeGroupListener = window.browser.onTabGroupsUpdated(setGroups)
    const removeExtensionManagerListener = window.browser.onOpenExtensionManager(() => {
      setInternalPage('extensions')
    })
    const removePersistenceErrorListener = window.browser.onPersistenceError(setErrorMessage)
    const removeAutoplayErrorListener = window.browser.onAutoplayRestoreError(setErrorMessage)
    const removeAdBlockStatusListener = window.browser.onAdBlockStatusUpdated(setAdBlockStatus)
    const removeBrowserSettingsListener = window.browser.onBrowserSettingsUpdated(() => {
      void window.browser
        .getTabs()
        .then((organization) => {
          setSearchEngineName(
            organization.searchEngines.find(
              (engine) => engine.id === organization.defaultSearchEngineId
            )?.name ?? 'Google'
          )
          setHomeUrl(organization.homeUrl)
          setAdBlockSettings(organization.adBlockSettings)
        })
        .catch((error: unknown) =>
          setErrorMessage(
            error instanceof Error ? error.message : 'No se pudo actualizar la configuración.'
          )
        )
    })
    const removeAutoplayModeListener = window.browser.onAutoplayModeUpdated((result) => {
      setAutoplayMode(result.autoplayMode)
      setPendingAutoplayMode(null)
      setAutoplayNotice(
        result.recreatedTabCount
          ? `Se recrearon ${result.recreatedTabCount} vistas de pestañas en las ventanas abiertas.`
          : 'La preferencia se guardó y se aplicará al crear las próximas pestañas.'
      )
    })
    const removeAuthListener = window.browser.onAuthChanged(({ user }) => {
      if (!user) {
        setWorkspaceUserId(null)
        setWorkspaces([])
        setActiveWorkspace(null)
        return
      }
      void window.browser
        .getTabs()
        .then((organization) => activateUserWorkspaces(user.id, organization))
        .catch((error: unknown) =>
          setErrorMessage(
            error instanceof Error ? error.message : 'No se pudieron cargar las pestañas.'
          )
        )
    })
    void Promise.all([window.browser.getTabs(), window.browser.getAuthUser()])
      .then(([organization, user]) => {
        if (!active) return
        if (user) {
          void activateUserWorkspaces(user.id, organization)
          return
        }
        applyOrganization(organization)
        const currentTab = organization.tabs.find((tab) => tab.id === organization.activeTabId)
        if (currentTab?.url) void window.browser.activateTab(currentTab.id)
      })
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudieron cargar las pestañas.'
        )
      )
    void window.browser
      .getDownloads()
      .then((initialDownloads) => {
        setDownloads((current) => {
          const merged = new Map(initialDownloads.map((download) => [download.id, download]))
          for (const download of current) merged.set(download.id, download)
          return [...merged.values()]
        })
      })
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudieron cargar las descargas.'
        )
      )
    void window.browser
      .getAdBlockStatus()
      .then(setAdBlockStatus)
      .catch((error: unknown) =>
        setAdBlockStatus({
          state: 'error',
          message:
            error instanceof Error ? error.message : 'No se pudo consultar el motor de protección.'
        })
      )
    void window.browser
      .getWindowState()
      .then(setMaximized)
      .catch((error: unknown) =>
        setErrorMessage(error instanceof Error ? error.message : 'No se pudo consultar la ventana.')
      )
    void window.browser
      .getBrowserFullscreen()
      .then(setBrowserFullscreen)
      .catch((error: unknown) =>
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudo consultar la pantalla completa.'
        )
      )
    return () => {
      active = false
      removeCreatedListener()
      removeUpdatedListener()
      removeOrganizationListener()
      removeAudioListener()
      removeDownloadListener()
      removeWindowStateListener()
      removeBrowserFullscreenListener()
      removePlayerFullscreenListener()
      removeGroupListener()
      removeExtensionManagerListener()
      removePersistenceErrorListener()
      removeAutoplayErrorListener()
      removeAdBlockStatusListener()
      removeBrowserSettingsListener()
      removeAutoplayModeListener()
      removeAuthListener()
    }
  }, [applyOrganization, updateDownload, updateTab])

  useLayoutEffect(() => {
    const element = viewportRef.current
    if (!element || menuOpen || !activeTab?.url) {
      runBrowserAction(
        window.browser.setViewport(null),
        'No se pudo actualizar el área de navegación.'
      )
      return
    }

    const updateBounds = (): void => {
      const rect = element.getBoundingClientRect()
      runBrowserAction(
        window.browser.setViewport({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          overlay: Boolean(internalPage)
        }),
        'No se pudo ajustar el área de navegación.'
      )
    }
    updateBounds()
    const observer = new ResizeObserver(updateBounds)
    observer.observe(element)
    return () => observer.disconnect()
  }, [
    activeTab?.id,
    activeTab?.url,
    browserFullscreen,
    internalPage,
    menuOpen,
    playerFullscreen,
    runBrowserAction
  ])

  const createTab = async (): Promise<string | undefined> => {
    try {
      const result = await window.browser.newTab()
      setTabs((current) => [...current.filter((tab) => tab.id !== result.tab.id), result.tab])
      setActiveTabId(result.activeTabId)
      setInternalPage(null)
      setErrorMessage('')
      return result.tab.id
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo crear la pestaña.')
      return undefined
    }
  }

  const selectTab = (tabId: string): void => {
    setActiveTabId(tabId)
    setInternalPage(null)
    void window.browser.activateTab(tabId).catch((error: unknown) => {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo cambiar de pestaña.')
    })
  }

  const closeTab = async (tabId: string): Promise<void> => {
    try {
      const result = await window.browser.closeTab(tabId)
      applyOrganization(result)
      setInternalPage(null)
      const active = result.tabs.find((tab) => tab.id === result.activeTabId)
      if (active?.url) {
        try {
          await window.browser.activateTab(active.id)
        } catch (error) {
          setErrorMessage(
            error instanceof Error ? error.message : 'No se pudo activar la pestaña siguiente.'
          )
        }
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo cerrar la pestaña.')
    }
  }

  const navigate = async (value: string): Promise<void> => {
    if (!value.trim()) {
      if (!activeTab) return
      setInternalPage(null)
      try {
        await window.browser.home(activeTab.id)
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'No se pudo abrir la página principal.'
        )
      }
      return
    }
    if (!activeTab) return
    setInternalPage(null)
    setErrorMessage('')
    try {
      await window.browser.navigate(activeTab.id, value)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo abrir la dirección.')
    }
  }

  const confirmAutoplayMode = async (): Promise<void> => {
    if (!pendingAutoplayMode) return
    setAutoplayApplying(true)
    try {
      const result = await window.browser.setAutoplayMode(pendingAutoplayMode)
      setAutoplayMode(result.autoplayMode)
      setPendingAutoplayMode(null)
      setAutoplayNotice(
        result.recreatedTabCount
          ? `Se recrearon ${result.recreatedTabCount} vistas de pestañas en las ventanas abiertas.`
          : 'La preferencia se guardó y se aplicará al crear las próximas pestañas.'
      )
      setErrorMessage('')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'No se pudo cambiar la reproducción automática.'
      )
    } finally {
      setAutoplayApplying(false)
    }
  }

  const updateAdBlockSettings = async (settings: AdBlockSettings): Promise<void> => {
    setAdBlockApplying(true)
    setAdBlockNotice('')
    try {
      const result = await window.browser.setAdBlockSettings(settings)
      setAdBlockSettings(result.settings)
      setAdBlockNotice(
        adBlockStatus.state === 'ready'
          ? result.reloadedTabCount > 0
            ? `Se guardó la configuración y se recargaron ${result.reloadedTabCount} pestañas.`
            : 'Se guardó la configuración.'
          : 'Se guardó la configuración, pero el motor de filtros no está disponible.'
      )
      setErrorMessage('')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'No se pudo cambiar la protección contra anuncios.'
      )
    } finally {
      setAdBlockApplying(false)
    }
  }

  const toggleBookmark = (): void => {
    if (!activeTab?.url) return
    const isSaved = bookmarks.some((item) => item.url === activeTab.url)
    const next = isSaved
      ? bookmarks.filter((item) => item.url !== activeTab.url)
      : [{ title: activeTab.title || activeTab.url, url: activeTab.url }, ...bookmarks]
    setBookmarks(next)
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next))
  }

  const bookmarked = Boolean(
    activeTab?.url &&
    activeTab.url !== 'navegador://home' &&
    bookmarks.some((item) => item.url === activeTab.url)
  )
  const menuAction = (action: string): void => {
    if (action === 'zoom-in' || action === 'zoom-out' || action === 'zoom-reset') {
      if (activeTab) {
        const direction = action === 'zoom-in' ? 1 : action === 'zoom-out' ? -1 : 0
        runBrowserAction(
          window.browser.zoom(activeTab.id, direction),
          'No se pudo cambiar el zoom.'
        )
      }
      return
    }
    if (action === 'devtools') {
      if (activeTab) {
        runBrowserAction(
          window.browser.openDevTools(activeTab.id),
          'No se pudieron abrir las herramientas.'
        )
      } else setInternalPage('devtools')
      return
    }
    if (action === 'history') {
      void navigate('navegador://history')
      return
    }
    if (action === 'settings') {
      void navigate('navegador://settings')
      return
    }
    setInternalPage(action)
  }

  return (
    <div
      className={`flex h-full w-full flex-col ${viewportOverlay ? 'bg-transparent' : 'bg-[#202124]'}`}
      style={getAppearanceCssVariables(appearanceSettings)}
    >
      <header
        className={`z-[1] flex-none ${browserFullscreen || playerFullscreen ? 'hidden' : ''}`}
      >
        <TabBar
          activeTabId={activeTabId}
          onClose={(id) => void closeTab(id)}
          onNewTab={createTab}
          onSelect={selectTab}
          tabs={tabs}
          groups={groups}
          onCreateGroup={async (tabId, title, color) => {
            const result = await runOrganizationAction(
              window.browser.createTabGroup(tabId, title, color)
            )
            return result?.groups.find((group) => group.tabIds.includes(tabId))?.id
          }}
          onUpdateGroup={(groupId, updates) => {
            void runOrganizationAction(window.browser.updateTabGroup(groupId, updates))
          }}
          onDropTab={(tabId, beforeTabId, groupId) => {
            const action = tabs.some((tab) => tab.id === tabId)
              ? window.browser.reorderTab(tabId, beforeTabId, groupId)
              : window.browser.transferTab(tabId, beforeTabId, groupId)
            void runOrganizationAction(action)
          }}
          onReorderGroups={(groupIds) => {
            void runOrganizationAction(window.browser.reorderTabGroups(groupIds))
          }}
          maximized={maximized}
          onMinimize={() =>
            runBrowserAction(window.browser.minimizeWindow(), 'No se pudo minimizar la ventana.')
          }
          onToggleMaximize={() =>
            runBrowserAction(
              window.browser.toggleMaximizeWindow(),
              'No se pudo cambiar el tamaño de la ventana.'
            )
          }
          onCloseWindow={() =>
            runBrowserAction(window.browser.closeWindow(), 'No se pudo cerrar la ventana.')
          }
          onError={setErrorMessage}
        />
        <NavigationBar
          bookmarked={bookmarked}
          onHome={() => {
            if (activeTab) {
              setInternalPage(null)
              runBrowserAction(
                window.browser.home(activeTab.id),
                'No se pudo volver a la página de inicio.'
              )
            }
          }}
          onBookmark={toggleBookmark}
          onHistoryAction={(action) => {
            if (activeTab) {
              runBrowserAction(
                window.browser.historyAction(activeTab.id, action),
                'No se pudo completar la acción de navegación.'
              )
            }
          }}
          onMenuAction={menuAction}
          onMenuOpenChange={setMenuOpen}
          onError={setErrorMessage}
          onNavigate={(value) => void navigate(value)}
          onNewTab={() => void createTab()}
          onNewWindow={() =>
            runBrowserAction(window.browser.openWindow(), 'No se pudo crear una ventana nueva.')
          }
          onManageExtensions={() => setInternalPage('extensions')}
          onInstallFromStore={() => {
            setInternalPage('extensions')
            setStoreInstallRequest((request) => request + 1)
          }}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          workspaceBusy={workspaceBusy}
          onSelectWorkspace={(workspace) => void selectWorkspace(workspace)}
          onCreateWorkspace={createWorkspace}
          onUpdateWorkspace={updateWorkspace}
          onDeleteWorkspace={deleteWorkspace}
          tab={activeTab}
        />
        {!activeTabIsHome && savedGroupsBarDisplay === 'all' && (
          <SavedTabGroupsBar
            api={window.browser}
            onError={setErrorMessage}
            transparentBackground={false}
          />
        )}
      </header>
      <BrowserViewport
        isFloating={viewportOverlay}
        adBlockApplying={adBlockApplying}
        adBlockNotice={adBlockNotice}
        adBlockSettings={adBlockSettings}
        adBlockStatus={adBlockStatus}
        autoplayMode={pendingAutoplayMode ?? autoplayMode}
        autoplayNotice={autoplayNotice}
        appearanceSettings={appearanceSettings}
        bookmarks={bookmarks}
        downloads={downloads}
        internalPage={internalPage}
        onClosePanel={() => setInternalPage(null)}
        onNavigate={(url) => void navigate(url)}
        onAdBlockSettingsChange={(settings) => void updateAdBlockSettings(settings)}
        onAppearanceSettingsChange={updateAppearanceSettings}
        onAutoplayModeChange={(mode) => {
          if (mode === autoplayMode) return
          setAutoplayNotice('')
          setPendingAutoplayMode(mode)
        }}
        onImportComplete={saveImportedData}
        homeUrl={homeUrl}
        searchEngineName={searchEngineName}
        storeInstallRequest={storeInstallRequest}
        updateActionError={updateActionError}
        updateState={updateState}
        tab={activeTab}
        onCheckForUpdates={checkForUpdates}
        onInstallUpdate={installUpdate}
        viewportRef={viewportRef}
      />
      {pendingAutoplayMode && (
        <div className="autoplay-dialog-backdrop">
          <section
            aria-labelledby="autoplay-dialog-title"
            aria-modal="true"
            className="autoplay-dialog"
            role="dialog"
          >
            <h2 id="autoplay-dialog-title">Aplicar reproducción automática</h2>
            <p>
              Para aplicar la política nueva, las pestañas abiertas con páginas se recrearán. Se
              intentará restaurar el historial, la URL y el estado de página guardado por Chromium.
              Se conservan las cookies y el almacenamiento persistente del perfil; el estado
              temporal no guardado de un sitio podría perderse.
            </p>
            <div className="autoplay-dialog-actions">
              <button
                disabled={autoplayApplying}
                onClick={() => setPendingAutoplayMode(null)}
                type="button"
              >
                Cancelar
              </button>
              <button
                disabled={autoplayApplying}
                onClick={() => void confirmAutoplayMode()}
                type="button"
              >
                {autoplayApplying ? 'Aplicando…' : 'Aplicar y recargar pestañas'}
              </button>
            </div>
          </section>
        </div>
      )}
      {errorMessage && (
        <div className="error-toast" role="alert">
          <AlertCircle size={16} />
          <span>{errorMessage}</span>
          <button aria-label="Descartar aviso" onClick={() => setErrorMessage('')} type="button">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

export default App
