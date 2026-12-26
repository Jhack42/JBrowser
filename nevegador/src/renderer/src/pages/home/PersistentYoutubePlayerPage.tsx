import { useCallback, useEffect, useState } from 'react'
import type { HomePresentationState, HomeTabPlaybackActivity } from '../../../../preload/types'
import HomeDynamicWallpaperPlayer from './components/HomeDynamicWallpaperPlayer'
import './backgrounds/backgrounds.css'

const initialActivity: HomeTabPlaybackActivity = {
  isActiveHomeTab: false,
  activeTabIsHome: false,
  isPlaybackOwner: true,
  persistentWallpaperId: null,
  activationId: 0,
  windowMinimized: false,
  tabPlayback: null,
  sharedPlayback: null
}

function PersistentYoutubePlayerPage(): React.JSX.Element {
  const [state, setState] = useState<HomePresentationState | null>(null)
  const [activity, setActivity] = useState(initialActivity)

  const refreshState = useCallback((): void => {
    void window.browserPersistentWallpaper
      .getPresentations()
      .then(setState)
      .catch((cause: unknown) =>
        console.error(
          cause instanceof Error ? cause.message : 'No se pudo cargar el fondo persistente.'
        )
      )
  }, [])

  const reportError = useCallback((message: string): void => {
    void window.browserPersistentWallpaper
      .reportError(message)
      .catch((cause: unknown) =>
        console.error(
          cause instanceof Error ? cause.message : 'No se pudo informar el error del reproductor.'
        )
      )
  }, [])
  const ignoreUpdate = useCallback((): void => {}, [])
  const ignoreAudioRegistration = useCallback((): void => {}, [])

  useEffect(() => {
    document.body.classList.add('persistent-wallpaper-player')
    return () => document.body.classList.remove('persistent-wallpaper-player')
  }, [])

  useEffect(() => {
    let active = true
    const unsubscribePresentations =
      window.browserPersistentWallpaper.onPresentationsUpdated(refreshState)
    const unsubscribeActivity = window.browserPersistentWallpaper.onPlaybackActivityChanged(
      (nextActivity) => {
        if (active) setActivity(nextActivity)
      }
    )

    refreshState()
    void window.browserPersistentWallpaper
      .getPlaybackActivity()
      .then((nextActivity) => {
        if (active) setActivity(nextActivity)
      })
      .catch((cause: unknown) => {
        reportError(
          cause instanceof Error
            ? cause.message
            : 'No se pudo consultar el estado del reproductor persistente.'
        )
      })

    return () => {
      active = false
      unsubscribePresentations()
      unsubscribeActivity()
    }
  }, [refreshState, reportError])

  const wallpaper = state?.wallpapers.find((item) => item.id === state.activeWallpaperId)
  if (
    !state ||
    wallpaper?.kind !== 'youtube' ||
    wallpaper.settings.tabPlaybackMode !== 'synchronize'
  ) {
    return <main className="persistent-wallpaper-player-root" />
  }

  return (
    <main className="persistent-wallpaper-player-root">
      <HomeDynamicWallpaperPlayer
        key={wallpaper.id}
        activity={activity}
        onError={reportError}
        onRegisterAudioControl={ignoreAudioRegistration}
        onUpdate={ignoreUpdate}
        persistentPlayer
        state={state}
        wallpaper={wallpaper}
      />
    </main>
  )
}

export default PersistentYoutubePlayerPage
