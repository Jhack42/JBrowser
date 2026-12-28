import { Globe2, LogIn, LogOut, SlidersHorizontal, UserRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  BrowserSearchSettings,
  ElectronAuthUser,
  HomeTabPlaybackActivity,
  SavedTabGroup
} from '../../../../preload/types'
import BackgroundLayer from './backgrounds/BackgroundLayer'
import HomeClock from './components/HomeClock'
import HomeCustomizationPanel from './components/HomeCustomizationPanel'
import HomeFooter from './components/HomeFooter'
import HomeDynamicWallpaperPlayer from './components/HomeDynamicWallpaperPlayer'
import HomePresentationPlayer from './components/HomePresentationPlayer'
import HomeSearch from './components/HomeSearch'
import HomeSavedTabGroups from './components/HomeSavedTabGroups'
import HomeShortcuts from './components/HomeShortcuts'
import { backgroundPresets } from './backgrounds/background-types'
import { useHomeBackground } from './hooks/useHomeBackground'
import { useHomePresentations } from './hooks/useHomePresentations'
import { useHomePage } from './hooks/useHomePage'
import { useHomeWidgets } from './hooks/useHomeWidgets'
import HomeWidgetHost from './widgets/HomeWidgetHost'
import HomeLoginDialog from './components/HomeLoginDialog'
import { navigate } from './services/home-service'
import { BUILTIN_SEARCH_ENGINES, DEFAULT_SEARCH_ENGINE_ID } from '../../../../shared/search-engines'
import './styles/home.css'

function HomePage(): React.JSX.Element {
  const [customizationOpen, setCustomizationOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [authUser, setAuthUser] = useState<ElectronAuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [savedTabGroups, setSavedTabGroups] = useState<SavedTabGroup[]>([])
  const [savedTabGroupsBusyId, setSavedTabGroupsBusyId] = useState<string | null>(null)
  const [savedTabGroupsError, setSavedTabGroupsError] = useState('')
  const youtubeAudioControl = useRef<((muted: boolean, volume: number) => void) | null>(null)
  const { bookmarks, error, setError } = useHomePage()
  const closeLogin = useCallback((): void => setLoginOpen(false), [])
  const handleSignedIn = useCallback((user: ElectronAuthUser): void => setAuthUser(user), [])
  const signOut = useCallback((): void => {
    void window.browserHome
      .signOut()
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')
      )
  }, [setError])
  const [searchSettings, setSearchSettings] = useState<BrowserSearchSettings>(() => ({
    searchEngines: BUILTIN_SEARCH_ENGINES.map((engine) => ({
      ...engine,
      isDefault: engine.id === DEFAULT_SEARCH_ENGINE_ID
    })),
    defaultSearchEngineId: DEFAULT_SEARCH_ENGINE_ID
  }))
  const [savingEngineId, setSavingEngineId] = useState<string | null>(null)
  const background = useHomeBackground()
  const presentations = useHomePresentations()
  const [tabActivity, setTabActivity] = useState<HomeTabPlaybackActivity>({
    isActiveHomeTab: false,
    activeTabIsHome: true,
    isPlaybackOwner: false,
    persistentWallpaperId: null,
    activationId: 0,
    windowMinimized: false,
    tabPlayback: null,
    sharedPlayback: null
  })
  const reportPresentationError = presentations.reportError
  const widgets = useHomeWidgets()
  const {
    addMedia: addBackgroundMedia,
    removeMedia: removeBackgroundMedia,
    reportError
  } = background
  const open = useCallback(
    (input: string): void => {
      void navigate(input).catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'No se pudo abrir la dirección.')
      )
    },
    [setError]
  )
  const selectSearchEngine = useCallback(
    (engineId: string): void => {
      setSavingEngineId(engineId)
      void window.browserHome
        .setDefaultSearchEngine(engineId)
        .then(setSearchSettings)
        .catch((cause: unknown) =>
          setError(
            cause instanceof Error ? cause.message : 'No se pudo guardar el motor de búsqueda.'
          )
        )
        .finally(() => setSavingEngineId(null))
    },
    [setError]
  )
  const onPresentationError = useCallback(
    (message: string): void => reportPresentationError(message),
    [reportPresentationError]
  )
  const registerYoutubeAudioControl = useCallback(
    (control: ((muted: boolean, volume: number) => void) | null): void => {
      youtubeAudioControl.current = control
    },
    []
  )
  useEffect(() => {
    let receivedUpdate = false
    const unsubscribe = window.browserHome.onSearchSettingsUpdated((settings) => {
      receivedUpdate = true
      setSearchSettings(settings)
    })
    void window.browserHome
      .getSearchSettings()
      .then((settings) => {
        if (!receivedUpdate) setSearchSettings(settings)
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo cargar el motor de búsqueda.')
      })
    return unsubscribe
  }, [setError])
  useEffect(() => {
    let active = true
    const unsubscribe = window.browserHome.onAuthChanged(({ user }) => {
      if (active) setAuthUser(user)
    })
    void window.browserHome
      .getAuthUser()
      .then((user) => {
        if (active) setAuthUser(user)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : 'No se pudo cargar la sesión de JBrowser.'
          )
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [setError])
  useEffect(() => {
    let active = true
    let requestId = 0
    const loadSavedGroups = (): void => {
      const currentRequestId = ++requestId
      void window.browserHome
        .getSavedTabGroups()
        .then((groups) => {
          if (!active || currentRequestId !== requestId) return
          setSavedTabGroups(groups)
          setSavedTabGroupsError('')
        })
        .catch((cause: unknown) => {
          if (active && currentRequestId === requestId) {
            setSavedTabGroupsError(
              cause instanceof Error
                ? cause.message
                : 'No se pudieron cargar los grupos de pestañas guardados.'
            )
          }
        })
    }
    const unsubscribe = window.browserHome.onSavedTabGroupsUpdated(loadSavedGroups)
    const unsubscribeAuth = window.browserHome.onAuthChanged(loadSavedGroups)
    loadSavedGroups()
    return () => {
      active = false
      unsubscribe()
      unsubscribeAuth()
    }
  }, [])
  const openSavedTabGroup = (groupId: string): void => {
    setSavedTabGroupsBusyId(groupId)
    setSavedTabGroupsError('')
    void window.browserHome
      .openSavedTabGroup(groupId)
      .then(() => setSavedTabGroups((groups) => groups.filter((group) => group.id !== groupId)))
      .catch((cause: unknown) => {
        setSavedTabGroupsError(
          cause instanceof Error ? cause.message : 'No se pudo restaurar el grupo de pestañas.'
        )
      })
      .finally(() => setSavedTabGroupsBusyId(null))
  }
  const deleteSavedTabGroup = (groupId: string): void => {
    setSavedTabGroupsBusyId(groupId)
    setSavedTabGroupsError('')
    void window.browserHome
      .deleteSavedTabGroup(groupId)
      .then(() => setSavedTabGroups((groups) => groups.filter((group) => group.id !== groupId)))
      .catch((cause: unknown) => {
        setSavedTabGroupsError(
          cause instanceof Error ? cause.message : 'No se pudo eliminar el grupo guardado.'
        )
      })
      .finally(() => setSavedTabGroupsBusyId(null))
  }
  const applyYoutubeAudioSettings = useCallback((muted: boolean, volume: number): void => {
    youtubeAudioControl.current?.(muted, volume)
  }, [])
  useEffect(() => {
    let active = true
    const update = (activity: HomeTabPlaybackActivity): void => {
      if (active) setTabActivity(activity)
    }
    const unsubscribe = window.browserHome.onTabPlaybackActivityChanged(update)
    void window.browserHome
      .getTabPlaybackActivity()
      .then(update)
      .catch((cause: unknown) => {
        if (active) {
          reportPresentationError(
            cause instanceof Error
              ? cause.message
              : 'No se pudo consultar la pestaña activa para el fondo.'
          )
        }
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [reportPresentationError])
  const presentationState = presentations.state
  const activeDynamicWallpaper = presentationState?.wallpapers.find(
    (wallpaper) => wallpaper.id === presentationState.activeWallpaperId
  )
  const persistentYoutubeActive =
    activeDynamicWallpaper?.kind === 'youtube' &&
    activeDynamicWallpaper.settings.tabPlaybackMode === 'synchronize' &&
    tabActivity.persistentWallpaperId === activeDynamicWallpaper.id
  useEffect(() => {
    document.body.classList.toggle('persistent-youtube-wallpaper', persistentYoutubeActive)
    return () => document.body.classList.remove('persistent-youtube-wallpaper')
  }, [persistentYoutubeActive])
  useEffect(() => {
    if (
      activeDynamicWallpaper?.kind !== 'youtube' ||
      activeDynamicWallpaper.settings.tabPlaybackMode !== 'synchronize' ||
      tabActivity.persistentWallpaperId === activeDynamicWallpaper.id
    ) {
      return
    }
    const timer = window.setTimeout(
      () => reportPresentationError('No se pudo iniciar el reproductor persistente de YouTube.'),
      1200
    )
    return () => window.clearTimeout(timer)
  }, [activeDynamicWallpaper, reportPresentationError, tabActivity.persistentWallpaperId])
  const onMediaError = useCallback(
    (): void => reportError('No se pudo cargar este archivo de fondo.'),
    [reportError]
  )
  const addMedia = useCallback(
    (file: File): void => {
      void addBackgroundMedia(file).catch((cause: unknown) =>
        reportError(cause instanceof Error ? cause.message : 'No se pudo guardar el fondo local.')
      )
    },
    [addBackgroundMedia, reportError]
  )
  const removeMedia = useCallback(
    (id: string): void => {
      void removeBackgroundMedia(id).catch((cause: unknown) =>
        reportError(cause instanceof Error ? cause.message : 'No se pudo eliminar el fondo local.')
      )
    },
    [removeBackgroundMedia, reportError]
  )
  const backgroundName =
    background.selection.kind === 'preset'
      ? (backgroundPresets.find((preset) => preset.id === background.selection.id)?.name ??
        'Personalizado')
      : (background.activeMedia?.name ?? 'Fondo propio')

  return (
    <main className="relative flex h-full w-full min-h-[420px] flex-col items-center overflow-hidden px-[clamp(22px,5vw,72px)] pb-[18px] pt-[26px]">
      {!activeDynamicWallpaper && (
        <BackgroundLayer
          media={background.activeMedia}
          fit={background.fit}
          onMediaError={onMediaError}
          selection={background.selection}
          videoRef={background.videoRef}
        />
      )}
      {activeDynamicWallpaper && presentationState ? (
        <HomeDynamicWallpaperPlayer
          key={activeDynamicWallpaper.id}
          onError={onPresentationError}
          onUpdate={(id, updates) => void presentations.updateWallpaper(id, updates)}
          onRegisterAudioControl={registerYoutubeAudioControl}
          activity={tabActivity}
          state={presentationState}
          wallpaper={activeDynamicWallpaper}
        />
      ) : (
        <HomePresentationPlayer onError={onPresentationError} state={presentations.state} />
      )}
      <header className="relative z-[1] flex w-full items-center justify-between">
        <div className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[0.01em] text-white/90">
          <span className="grid h-[35px] w-[35px] flex-none place-items-center rounded-xl border border-[#d6e0ff]/20 bg-[#101626]/45 text-[#c3d2ff] backdrop-blur-xl">
            <Globe2 size={20} strokeWidth={1.7} />
          </span>
          <span>Navegador</span>
          <span className="mt-[3px] -ml-[7px] self-start text-[7px] font-bold tracking-[1px] text-[#bccaf2]/70">
            STUDIO
          </span>
        </div>
        <div className="flex items-center gap-2">
          {authLoading ? (
            <span
              aria-label="Cargando sesión"
              className="h-[39px] w-[120px] animate-pulse rounded-full border border-white/10 bg-white/[0.04]"
              role="status"
            />
          ) : authUser ? (
            <button
              aria-label={`Cerrar sesión de ${authUser.correo}`}
              className="inline-flex h-[39px] max-w-[190px] items-center gap-2 rounded-full border border-white/20 bg-[#131927]/55 px-3 text-xs text-white/90 backdrop-blur-xl transition hover:-translate-y-px hover:border-[#cfdcff]/40 hover:bg-[#1e273c]/70"
              onClick={signOut}
              title={`Cerrar sesión de ${authUser.correo}`}
              type="button"
            >
              <UserRound className="shrink-0 text-[#c3b3ff]" size={15} />
              <span className="max-w-[125px] truncate">{authUser.nombreUsuario}</span>
              <LogOut className="shrink-0 text-white/50" size={14} />
            </button>
          ) : (
            <button
              className="inline-flex h-[39px] items-center gap-2 rounded-full border border-[#ad9aff]/40 bg-[#5140a5]/35 px-3.5 text-xs font-medium text-white/95 backdrop-blur-xl transition hover:-translate-y-px hover:border-[#cfc2ff]/70 hover:bg-[#6450bd]/50"
              onClick={() => setLoginOpen(true)}
              type="button"
            >
              <LogIn size={15} />
              Iniciar sesión
            </button>
          )}
          <button
            aria-expanded={customizationOpen}
            className="inline-flex h-[39px] items-center gap-2 rounded-full border border-white/20 bg-[#131927]/55 px-3.5 text-xs text-white/90 backdrop-blur-xl transition hover:-translate-y-px hover:border-[#cfdcff]/40 hover:bg-[#1e273c]/70"
            onClick={() => setCustomizationOpen(true)}
            type="button"
          >
            <SlidersHorizontal size={16} />
            Personalizar
          </button>
        </div>
      </header>
      <section className="relative z-[1] flex min-h-0 w-full max-w-[700px] flex-1 flex-col items-center justify-center overflow-y-auto overflow-x-hidden px-0 py-6 text-center">
        <HomeClock />
        <p className="mt-[22px] mb-6 text-[14px] font-normal text-[#ecf0fa]/80">
          Un espacio para explorar.
        </p>
        <HomeSearch
          onSearch={open}
          onSelectEngine={selectSearchEngine}
          savingEngineId={savingEngineId}
          searchEngines={searchSettings.searchEngines}
          selectedEngineId={searchSettings.defaultSearchEngineId}
        />
        <HomeShortcuts bookmarks={bookmarks} onOpen={open} />
        <HomeSavedTabGroups
          busyGroupId={savedTabGroupsBusyId}
          groups={savedTabGroups}
          onDelete={deleteSavedTabGroup}
          onOpen={openSavedTabGroup}
        />
        <HomeWidgetHost enabledIds={widgets.enabledIds} />
        {(error ||
          savedTabGroupsError ||
          background.error ||
          presentations.error ||
          widgets.error) && (
          <p className="mt-4 max-w-[600px] text-xs text-[#ffd1d1] drop-shadow" role="alert">
            {error ||
              savedTabGroupsError ||
              background.error ||
              presentations.error ||
              widgets.error}
          </p>
        )}
      </section>
      <HomeFooter backgroundName={backgroundName} onCustomize={() => setCustomizationOpen(true)} />
      {customizationOpen && (
        <HomeCustomizationPanel
          enabledWidgetIds={widgets.enabledIds}
          error={background.error || widgets.error}
          media={background.media}
          fit={background.fit}
          presentationState={presentations.state}
          presentationBusy={presentations.busy}
          presentationError={presentations.error}
          onAddMedia={addMedia}
          onClearError={background.clearError}
          onClose={() => setCustomizationOpen(false)}
          onRemoveMedia={removeMedia}
          onSelectMedia={background.selectMedia}
          onSelectPreset={background.selectPreset}
          onSetFit={(fit) => {
            background.setFit(fit)
            const active = presentations.state?.wallpapers.find(
              (wallpaper) => wallpaper.id === presentations.state?.activeWallpaperId
            )
            if (active && active.settings.fit !== fit) {
              void presentations.updateWallpaper(active.id, {
                settings: { ...active.settings, fit }
              })
            }
          }}
          onChoosePresentationFolder={() => void presentations.chooseFolder()}
          onRefreshPresentationFolder={() => void presentations.refreshFolder()}
          onSetPresentationSettings={(settings) => void presentations.setSettings(settings)}
          onCreatePresentationCollection={(name, description) =>
            void presentations.createCollection(name, description)
          }
          onUpdatePresentationCollection={(id, name, description) =>
            void presentations.updateCollection(id, name, description)
          }
          onDeletePresentationCollection={(id) => void presentations.deleteCollection(id)}
          onAddPresentationImages={(id) => void presentations.addImages(id)}
          onRemovePresentationImage={(collectionId, imageId) =>
            void presentations.removeImage(collectionId, imageId)
          }
          onReorderPresentationImages={(collectionId, imageIds) =>
            void presentations.reorderImages(collectionId, imageIds)
          }
          onPresentationError={onPresentationError}
          onChooseDynamicWallpaperFiles={() => void presentations.chooseWallpaperFiles()}
          onDropDynamicWallpapers={(files) => void presentations.addDroppedWallpapers(files)}
          onAddRemoteWallpaper={(url, name) => void presentations.addRemoteWallpaper(url, name)}
          onAddPresentationWallpaper={(source, collectionId) =>
            void presentations.addPresentationWallpaper(source, collectionId)
          }
          onSelectDynamicWallpaper={(id) => void presentations.selectWallpaper(id)}
          onRemoveDynamicWallpaper={(id) => void presentations.removeWallpaper(id)}
          onUpdateDynamicWallpaper={(id, updates) =>
            void presentations.updateWallpaper(id, updates)
          }
          onDynamicWallpaperAudioSettingsChange={applyYoutubeAudioSettings}
          onToggleWidget={widgets.toggleWidget}
          selection={background.selection}
        />
      )}
      {loginOpen && <HomeLoginDialog onClose={closeLogin} onSignedIn={handleSignedIn} />}
    </main>
  )
}

export default HomePage
