import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  HomeDynamicWallpaper,
  HomePresentationImage,
  HomePresentationState,
  HomeTabPlaybackActivity,
  HomeWallpaperPlaybackPosition
} from '../../../../../preload/types'

interface HomeDynamicWallpaperPlayerProps {
  wallpaper: HomeDynamicWallpaper
  state: HomePresentationState
  activity: HomeTabPlaybackActivity
  persistentPlayer?: boolean
  onError: (message: string) => void
  onUpdate: (id: string, updates: { settings: HomeDynamicWallpaper['settings'] }) => void
  onRegisterAudioControl: (control: ((muted: boolean, volume: number) => void) | null) => void
}

function canPlayWallpaper(
  wallpaper: HomeDynamicWallpaper,
  activity: HomeTabPlaybackActivity
): boolean {
  if (activity.windowMinimized && wallpaper.settings.pauseWhenMinimized) return false
  if (!wallpaper.settings.autoplay) return false
  if (activity.isActiveHomeTab) return true
  return (
    !activity.activeTabIsHome &&
    activity.isPlaybackOwner &&
    wallpaper.settings.nonHomePlayback !== 'mute-pause'
  )
}

function isWallpaperMuted(
  wallpaper: HomeDynamicWallpaper,
  activity: HomeTabPlaybackActivity
): boolean {
  return (
    wallpaper.settings.muted ||
    (!activity.activeTabIsHome &&
      activity.isPlaybackOwner &&
      wallpaper.settings.nonHomePlayback !== 'continue-audio')
  )
}

function getActivationPosition(
  wallpaper: HomeDynamicWallpaper,
  activity: HomeTabPlaybackActivity
): HomeWallpaperPlaybackPosition | null {
  if (wallpaper.settings.tabPlaybackMode === 'synchronize') {
    return activity.sharedPlayback?.wallpaperId === wallpaper.id ? activity.sharedPlayback : null
  }
  if (wallpaper.settings.tabPlaybackMode === 'resume') {
    return activity.tabPlayback?.wallpaperId === wallpaper.id ? activity.tabPlayback : null
  }
  return null
}

interface YouTubePlayer {
  destroy: () => void
  getIframe: () => HTMLIFrameElement
  getCurrentTime: () => number
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  mute: () => void
  unMute: () => void
  setVolume: (volume: number) => void
  setPlaybackRate: (rate: number) => void
  setLoop: (loop: boolean) => void
  playVideo: () => void
  pauseVideo: () => void
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      playerVars: Record<string, number | string>
      events: {
        onReady: (event: { target: YouTubePlayer }) => void
        onError: (event: { data: number }) => void
      }
    }
  ) => YouTubePlayer
}

declare global {
  interface Window {
    YT?: YouTubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

let youtubeApiPromise: Promise<void> | null = null

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve()
  if (youtubeApiPromise) return youtubeApiPromise
  youtubeApiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      youtubeApiPromise = null
      reject(new Error('No se pudo cargar el reproductor oficial de YouTube.'))
    }
    window.onYouTubeIframeAPIReady = resolve
    document.head.append(script)
  })
  return youtubeApiPromise
}

function extractYouTubeId(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    let id = ''
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] ?? ''
    else if (host === 'youtube.com' || host === 'm.youtube.com') {
      const path = url.pathname.split('/').filter(Boolean)
      if (url.pathname === '/watch') id = url.searchParams.get('v') ?? ''
      else if (['shorts', 'embed', 'live'].includes(path[0] ?? '')) id = path[1] ?? ''
    }
    return /^[\w-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

function YouTubeWallpaper({
  wallpaper,
  activity,
  persistentPlayer,
  onError,
  onUpdate,
  onRegisterAudioControl
}: {
  wallpaper: HomeDynamicWallpaper
  activity: HomeTabPlaybackActivity
  persistentPlayer: boolean
  onError: (message: string) => void
  onUpdate: HomeDynamicWallpaperPlayerProps['onUpdate']
  onRegisterAudioControl: HomeDynamicWallpaperPlayerProps['onRegisterAudioControl']
}): React.JSX.Element {
  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YouTubePlayer | null>(null)
  const videoId = extractYouTubeId(wallpaper.url)
  const { settings } = wallpaper
  const settingsRef = useRef(settings)
  const activityRef = useRef(activity)
  const wallpaperRef = useRef(wallpaper)
  const shouldPlay = canPlayWallpaper(wallpaper, activity)
  const effectiveMuted = isWallpaperMuted(wallpaper, activity)
  const activationIdRef = useRef(-1)
  const toggleMuted = (): void => {
    const muted = !settings.muted
    const volume = !muted && settings.volume === 0 ? 50 : settings.volume
    if (muted) {
      playerRef.current?.mute()
    } else {
      playerRef.current?.setVolume(volume)
      playerRef.current?.unMute()
      if (canPlayWallpaper({ ...wallpaper, settings: { ...settings, muted, volume } }, activity)) {
        playerRef.current?.playVideo()
      }
    }
    onUpdate(wallpaper.id, { settings: { ...settings, muted, volume } })
  }
  const togglePlayback = (): void => {
    const autoplay = !settings.autoplay
    if (autoplay) playerRef.current?.playVideo()
    else playerRef.current?.pauseVideo()
    onUpdate(wallpaper.id, { settings: { ...settings, autoplay } })
  }

  useEffect(() => {
    settingsRef.current = settings
    activityRef.current = activity
    wallpaperRef.current = wallpaper
  }, [activity, settings, wallpaper])

  useEffect(() => {
    if (!videoId || !mountRef.current) {
      onError('El enlace de YouTube no contiene un video válido.')
      return
    }
    let active = true
    let player: YouTubePlayer | null = null
    void loadYouTubeApi()
      .then(() => {
        if (!active || !mountRef.current || !window.YT) return
        const currentWallpaper = { ...wallpaperRef.current, settings: settingsRef.current }
        player = new window.YT.Player(mountRef.current, {
          videoId,
          playerVars: {
            autoplay: canPlayWallpaper(currentWallpaper, activityRef.current) ? 1 : 0,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            loop: settingsRef.current.loop ? 1 : 0,
            modestbranding: 1,
            mute: isWallpaperMuted(currentWallpaper, activityRef.current) ? 1 : 0,
            playsinline: 1,
            playlist: videoId,
            rel: 0,
            origin: window.location.origin
          },
          events: {
            onReady: (event) => {
              playerRef.current = event.target
              event.target.getIframe().allow = 'autoplay; encrypted-media; picture-in-picture'
              event.target.setVolume(settingsRef.current.volume)
              event.target.setPlaybackRate(settingsRef.current.speed)
              event.target.setLoop(settingsRef.current.loop)
              const latestWallpaper = { ...wallpaperRef.current, settings: settingsRef.current }
              if (isWallpaperMuted(latestWallpaper, activityRef.current)) event.target.mute()
              else event.target.unMute()
              const activation = activityRef.current
              const playbackPosition = persistentPlayer
                ? null
                : getActivationPosition(latestWallpaper, activation)
              if (!persistentPlayer) {
                if (
                  settingsRef.current.tabPlaybackMode === 'restart' &&
                  activation.isActiveHomeTab
                ) {
                  event.target.seekTo(0, true)
                } else if (activation.isActiveHomeTab && playbackPosition) {
                  event.target.seekTo(playbackPosition.positionSeconds, true)
                }
              }
              activationIdRef.current = activation.activationId
              if (canPlayWallpaper(latestWallpaper, activation)) event.target.playVideo()
              onRegisterAudioControl((muted, volume) => {
                event.target.setVolume(volume)
                if (muted) event.target.mute()
                else {
                  event.target.unMute()
                  const currentWallpaper = {
                    ...wallpaperRef.current,
                    settings: settingsRef.current
                  }
                  if (canPlayWallpaper(currentWallpaper, activityRef.current)) {
                    event.target.playVideo()
                  }
                }
              })
            },
            onError: (event) =>
              onError(
                event.data === 101 || event.data === 150
                  ? 'Este video no permite reproducción insertada por YouTube.'
                  : event.data === 153
                    ? 'YouTube rechazó la identificación de esta aplicación (error 153).'
                    : `YouTube no pudo reproducir el video (error ${event.data}).`
              )
          }
        })
      })
      .catch((cause: unknown) =>
        onError(
          cause instanceof Error ? cause.message : 'No se pudo iniciar el reproductor de YouTube.'
        )
      )
    return () => {
      active = false
      playerRef.current = null
      onRegisterAudioControl(null)
      player?.destroy()
    }
  }, [onError, onRegisterAudioControl, persistentPlayer, videoId])

  useEffect(() => {
    const player = playerRef.current
    if (!player) return
    if (effectiveMuted) player.mute()
    else player.unMute()
    player.setVolume(settings.volume)
    player.setPlaybackRate(settings.speed)
  }, [effectiveMuted, settings.speed, settings.volume])

  useEffect(() => {
    playerRef.current?.setLoop(settings.loop)
  }, [settings.loop])

  useEffect(() => {
    const player = playerRef.current
    if (!player) return
    if (shouldPlay) player.playVideo()
    else player.pauseVideo()
  }, [shouldPlay])

  useEffect(() => {
    if (persistentPlayer) return
    if (!activity.isActiveHomeTab || activationIdRef.current === activity.activationId) return
    activationIdRef.current = activity.activationId
    const player = playerRef.current
    if (!player) return
    const position = getActivationPosition(wallpaper, activity)
    if (settings.tabPlaybackMode === 'restart') player.seekTo(0, true)
    else if (position) player.seekTo(position.positionSeconds, true)
  }, [activity, persistentPlayer, settings.tabPlaybackMode, wallpaper])

  useEffect(() => {
    const updateVisibility = (): void => {
      const activePlayer = playerRef.current
      if (!activePlayer) return
      if (document.hidden && activity.isActiveHomeTab && settings.pauseWhenMinimized) {
        activePlayer.pauseVideo()
      } else if (shouldPlay) {
        activePlayer.playVideo()
      }
    }
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [activity.isActiveHomeTab, settings.pauseWhenMinimized, shouldPlay])

  useEffect(() => {
    if (
      !activity.isPlaybackOwner ||
      (wallpaper.kind === 'youtube' && settings.tabPlaybackMode === 'synchronize')
    ) {
      return
    }
    const timer = window.setInterval(() => {
      const position = playerRef.current?.getCurrentTime()
      if (typeof position !== 'number' || !Number.isFinite(position) || position < 0) return
      void window.browserHome
        .reportWallpaperPlayback(wallpaper.id, position, 0, activity.activationId)
        .catch((cause: unknown) =>
          onError(
            cause instanceof Error ? cause.message : 'No se pudo sincronizar la posición del video.'
          )
        )
    }, 1000)
    return () => window.clearInterval(timer)
  }, [
    activity.activationId,
    activity.isPlaybackOwner,
    onError,
    settings.tabPlaybackMode,
    wallpaper.id,
    wallpaper.kind
  ])

  return (
    <>
      <div
        aria-label="Video de YouTube"
        className={`dynamic-wallpaper-youtube fit-${settings.fit}`}
      >
        <div ref={mountRef} />
      </div>
      {!persistentPlayer && (
        <div
          aria-label="Controles del video de YouTube"
          className="presentation-player-controls"
          role="group"
        >
          <button
            aria-label={settings.autoplay ? 'Pausar video' : 'Reanudar video'}
            onClick={togglePlayback}
            type="button"
          >
            {settings.autoplay ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            aria-label={settings.muted ? 'Activar sonido' : 'Silenciar'}
            onClick={toggleMuted}
            type="button"
          >
            {settings.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      )}
    </>
  )
}

function HomeDynamicWallpaperPlayer({
  wallpaper,
  state,
  activity,
  persistentPlayer = false,
  onError,
  onUpdate,
  onRegisterAudioControl
}: HomeDynamicWallpaperPlayerProps): React.JSX.Element | null {
  const videoRef = useRef<HTMLVideoElement>(null)
  const activationIdRef = useRef(-1)
  const [slideSelection, setSlideSelection] = useState({ activationId: -1, index: 0 })
  const [loadedImage, setLoadedImage] = useState<{ key: string; url: string } | null>(null)
  const [playback, setPlayback] = useState({
    autoplay: wallpaper.settings.autoplay,
    playing: wallpaper.settings.autoplay
  })
  const playing =
    playback.autoplay === wallpaper.settings.autoplay
      ? playback.playing
      : wallpaper.settings.autoplay
  const shouldPlay = canPlayWallpaper(wallpaper, activity)
  const effectiveMuted = isWallpaperMuted(wallpaper, activity)
  const canAdvancePresentation =
    activity.isActiveHomeTab ||
    (!activity.activeTabIsHome &&
      activity.isPlaybackOwner &&
      wallpaper.settings.nonHomePlayback !== 'mute-pause')
  const presentationImages = useMemo((): HomePresentationImage[] => {
    if (wallpaper.kind !== 'presentation') return []
    if (wallpaper.presentationSource === 'folder') return state.folderImages
    return (
      state.collections.find((item) => item.id === wallpaper.presentationCollectionId)?.images ?? []
    )
  }, [
    state.collections,
    state.folderImages,
    wallpaper.kind,
    wallpaper.presentationCollectionId,
    wallpaper.presentationSource
  ])
  const activationPosition = activity.isActiveHomeTab
    ? getActivationPosition(wallpaper, activity)
    : null
  const activationSlideIndex =
    activity.isActiveHomeTab && wallpaper.settings.tabPlaybackMode === 'restart'
      ? 0
      : activationPosition && presentationImages.length > 0
        ? activationPosition.slideIndex % presentationImages.length
        : undefined
  const index =
    slideSelection.activationId === activity.activationId
      ? slideSelection.index
      : (activationSlideIndex ?? slideSelection.index)
  const assetImageId = wallpaper.kind === 'image' ? wallpaper.id : presentationImages[index]?.id
  const imageKey =
    wallpaper.kind === 'presentation'
      ? `${wallpaper.id}:${wallpaper.presentationSource}:${wallpaper.presentationCollectionId}:${assetImageId ?? ''}`
      : wallpaper.id
  const imageSourceType = wallpaper.presentationSource ?? 'collection'

  useEffect(() => {
    if (!assetImageId || (wallpaper.kind !== 'image' && wallpaper.kind !== 'presentation')) return
    let active = true
    let objectUrl = ''
    const imageRequest =
      wallpaper.kind === 'image'
        ? window.browserHome.getDynamicWallpaperAsset(wallpaper.id)
        : window.browserHome.getPresentationImage(
            imageSourceType,
            assetImageId,
            wallpaper.presentationCollectionId,
            false
          )
    void imageRequest
      .then((image) => {
        if (!active) return
        objectUrl = URL.createObjectURL(
          new Blob([Uint8Array.from(image.bytes)], { type: image.mimeType })
        )
        setLoadedImage({ key: imageKey, url: objectUrl })
      })
      .catch((cause: unknown) =>
        onError(cause instanceof Error ? cause.message : 'No se pudo cargar la imagen del fondo.')
      )
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [
    assetImageId,
    imageKey,
    imageSourceType,
    onError,
    wallpaper.id,
    wallpaper.kind,
    wallpaper.presentationCollectionId,
    wallpaper.presentationSource
  ])

  const next = useCallback((): void => {
    if (presentationImages.length < 2) return
    let nextIndex = (index + 1) % presentationImages.length
    if (wallpaper.settings.order === 'random') {
      const candidate = Math.floor(Math.random() * presentationImages.length)
      nextIndex = candidate === index ? (index + 1) % presentationImages.length : candidate
    }
    setSlideSelection({ activationId: activity.activationId, index: nextIndex })
  }, [activity.activationId, index, presentationImages.length, wallpaper.settings.order])

  const previous = (): void => {
    if (presentationImages.length < 2) return
    setSlideSelection({
      activationId: activity.activationId,
      index: (index - 1 + presentationImages.length) % presentationImages.length
    })
  }

  useEffect(() => {
    if (!activity.isActiveHomeTab || activationIdRef.current === activity.activationId) return
    activationIdRef.current = activity.activationId
    if (wallpaper.settings.tabPlaybackMode === 'restart') {
      if (videoRef.current) videoRef.current.currentTime = 0
    } else if (activationPosition && wallpaper.kind === 'video' && videoRef.current) {
      videoRef.current.currentTime = activationPosition.positionSeconds
    }
  }, [activity, activationPosition, wallpaper])

  useEffect(() => {
    if (
      wallpaper.kind !== 'presentation' ||
      !playing ||
      !canAdvancePresentation ||
      presentationImages.length < 2
    ) {
      return
    }
    const timer = window.setInterval(next, wallpaper.settings.intervalSeconds * 1000)
    return () => window.clearInterval(timer)
  }, [
    next,
    canAdvancePresentation,
    playing,
    presentationImages.length,
    wallpaper.kind,
    wallpaper.settings.autoplay,
    wallpaper.settings.intervalSeconds
  ])

  useEffect(() => {
    const video = videoRef.current
    if (!video || wallpaper.kind !== 'video') return
    const updateVideo = (): void => {
      if (document.hidden && activity.isActiveHomeTab && wallpaper.settings.pauseWhenMinimized) {
        video.pause()
      } else if (shouldPlay) {
        void video.play().catch(() => {
          onError('No se pudo iniciar la reproducción del video local.')
        })
      } else {
        video.pause()
      }
    }
    video.muted = effectiveMuted
    video.volume = wallpaper.settings.volume / 100
    video.playbackRate = wallpaper.settings.speed
    updateVideo()
    document.addEventListener('visibilitychange', updateVideo)
    return () => document.removeEventListener('visibilitychange', updateVideo)
  }, [
    onError,
    wallpaper.kind,
    activity.isActiveHomeTab,
    effectiveMuted,
    wallpaper.settings.pauseWhenMinimized,
    wallpaper.settings.speed,
    wallpaper.settings.volume,
    shouldPlay
  ])

  useEffect(() => {
    if (!activity.isPlaybackOwner) return
    const timer = window.setInterval(() => {
      const positionSeconds = wallpaper.kind === 'video' ? (videoRef.current?.currentTime ?? 0) : 0
      if (!Number.isFinite(positionSeconds) || positionSeconds < 0) return
      void window.browserHome
        .reportWallpaperPlayback(wallpaper.id, positionSeconds, index, activity.activationId)
        .catch((cause: unknown) =>
          onError(
            cause instanceof Error ? cause.message : 'No se pudo sincronizar la posición del fondo.'
          )
        )
    }, 1000)
    return () => window.clearInterval(timer)
  }, [
    activity.activationId,
    activity.isPlaybackOwner,
    index,
    onError,
    wallpaper.id,
    wallpaper.kind,
    wallpaper.settings.tabPlaybackMode
  ])

  const setMuted = (): void => {
    const video = videoRef.current
    const muted = !wallpaper.settings.muted
    const volume = !muted && wallpaper.settings.volume === 0 ? 50 : wallpaper.settings.volume
    if (video) {
      video.muted = muted
      video.volume = volume / 100
    }
    onUpdate(wallpaper.id, {
      settings: { ...wallpaper.settings, muted, volume }
    })
  }

  if (wallpaper.kind === 'web' && wallpaper.url) {
    return (
      <div
        className="dynamic-wallpaper-surface"
        style={{ filter: `blur(${wallpaper.settings.blur}px)` }}
      >
        <iframe
          allow="autoplay; fullscreen; picture-in-picture"
          className="dynamic-wallpaper-web"
          onLoad={() => undefined}
          referrerPolicy="no-referrer"
          sandbox="allow-forms allow-scripts allow-pointer-lock"
          src={wallpaper.url}
          style={{ pointerEvents: wallpaper.settings.interactive ? 'auto' : 'none' }}
          title={wallpaper.name}
        />
        <div
          className="presentation-dim"
          style={{ opacity: wallpaper.settings.dim / 100, pointerEvents: 'none' }}
        />
      </div>
    )
  }

  if (wallpaper.kind === 'youtube') {
    if (wallpaper.settings.tabPlaybackMode === 'synchronize' && !persistentPlayer) {
      const persistent = activity.persistentWallpaperId === wallpaper.id
      return (
        <div
          className={`dynamic-wallpaper-surface${persistent ? ' dynamic-wallpaper-persistent-youtube' : ''}`}
        />
      )
    }
    return (
      <div
        className="dynamic-wallpaper-surface"
        style={{ filter: `blur(${wallpaper.settings.blur}px)` }}
      >
        <YouTubeWallpaper
          activity={activity}
          onError={onError}
          onRegisterAudioControl={onRegisterAudioControl}
          onUpdate={onUpdate}
          persistentPlayer={persistentPlayer}
          wallpaper={wallpaper}
        />
        <div
          className="presentation-dim"
          style={{ opacity: wallpaper.settings.dim / 100, pointerEvents: 'none' }}
        />
      </div>
    )
  }

  const slideshow = wallpaper.kind === 'presentation'
  const mediaUrl = wallpaper.kind === 'video' ? `navegador://wallpaper/${wallpaper.id}` : undefined
  return (
    <div
      className="dynamic-wallpaper-surface"
      style={{ filter: `blur(${wallpaper.settings.blur}px)` }}
    >
      {wallpaper.kind === 'video' && (
        <video
          autoPlay={shouldPlay}
          className={`dynamic-wallpaper-media fit-${wallpaper.settings.fit}`}
          loop={wallpaper.settings.loop}
          muted={effectiveMuted}
          playsInline
          ref={videoRef}
          src={mediaUrl}
        />
      )}
      {wallpaper.kind !== 'video' && loadedImage?.key === imageKey && (
        <img
          alt=""
          className={`dynamic-wallpaper-media fit-${wallpaper.settings.fit}${wallpaper.settings.transition === 'ken-burns' && wallpaper.settings.fit === 'cover' ? ' ken-burns' : ''}`}
          key={imageKey}
          onError={() => onError('No se pudo mostrar la imagen del fondo.')}
          src={loadedImage.url}
        />
      )}
      <div
        className="presentation-dim"
        style={{ opacity: wallpaper.settings.dim / 100, pointerEvents: 'none' }}
      />
      {slideshow && presentationImages.length > 0 && (
        <div
          aria-label="Controles de la presentación"
          className="presentation-player-controls"
          role="group"
        >
          <button aria-label="Imagen anterior" onClick={previous} type="button">
            <SkipBack size={16} />
          </button>
          <button
            aria-label={playing ? 'Pausar presentación' : 'Reanudar presentación'}
            onClick={() =>
              setPlayback({ autoplay: wallpaper.settings.autoplay, playing: !playing })
            }
            type="button"
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button aria-label="Imagen siguiente" onClick={next} type="button">
            <SkipForward size={16} />
          </button>
          <span>
            {index + 1} / {presentationImages.length}
          </span>
        </div>
      )}
      {wallpaper.kind === 'video' && (
        <div
          aria-label="Controles del video local"
          className="presentation-player-controls"
          role="group"
        >
          <button
            aria-label={wallpaper.settings.autoplay ? 'Pausar video' : 'Reanudar video'}
            onClick={() =>
              onUpdate(wallpaper.id, {
                settings: { ...wallpaper.settings, autoplay: !wallpaper.settings.autoplay }
              })
            }
            type="button"
          >
            {wallpaper.settings.autoplay ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            aria-label={wallpaper.settings.muted ? 'Activar sonido' : 'Silenciar'}
            onClick={setMuted}
            type="button"
          >
            {wallpaper.settings.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      )}
    </div>
  )
}

export default HomeDynamicWallpaperPlayer
