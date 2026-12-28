'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { config, getLocalVideoStreamUrl } from '@/lib/config'
import type { ShortsCinematicState } from '@/components/modulos/shorts/types'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Gauge,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Settings,
  Sparkles,
  StickyNote,
  TimerReset,
  Volume2,
  VolumeX,
  MoreVertical,
  Subtitles,
} from 'lucide-react'
import { usePersistentSeriePlayer } from '@/components/reproductor/serie/PersistentSeriePlayerProvider'
import { listenForShortMediaErrors, loadShortStreamInfo, notifyShortStreamError } from './stream-api'

const sliderStyles = `
  .slider-progress,.slider-volume{-webkit-appearance:none;appearance:none;height:4px;border-radius:2px;outline:none;cursor:pointer;transition:height .15s ease}
  .slider-progress::-webkit-slider-thumb,.slider-volume::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;opacity:0}
  .slider-progress::-moz-range-thumb,.slider-volume::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:none;opacity:0}
  .slider-progress:hover,.slider-volume:hover{height:6px}
  .slider-progress:hover::-webkit-slider-thumb,.slider-volume:hover::-webkit-slider-thumb,.slider-progress:active::-webkit-slider-thumb,.slider-volume:active::-webkit-slider-thumb,.slider-progress:hover::-moz-range-thumb,.slider-volume:hover::-moz-range-thumb,.slider-progress:active::-moz-range-thumb,.slider-volume:active::-moz-range-thumb{opacity:1}
`

interface StreamUrlLocalPlayerProps {
  videoSlug: string
  backendUrl?: string
  poster?: string
  title?: string
  artist?: string
  channelAvatar?: string
  initialTime?: number | null
  onAspectRatioChange?: (aspectRatio: number) => void
  onCinematicStateChange?: (state: ShortsCinematicState) => void
  onTimeUpdate?: (currentTime: number, duration: number) => void
  onPause?: (currentTime: number, duration: number) => void
  onSeeked?: (currentTime: number, duration: number) => void
  onEnded?: (currentTime: number, duration: number) => void
}

interface VideoInfoLocal {
  success: boolean
  title: string
  description: string
  duration: number
}

type SettingsView = 'main' | 'timer' | 'speed' | 'quality' | 'cinematic'

type CinematicMode = 'off' | 'segmentado' | 'anillo' | 'pegado'

type CinematicPalette = {
  centerColor: string
  leftColor: string
  rightColor: string
  topColor: string
  bottomColor: string
  topLeftColor: string
  topRightColor: string
  bottomLeftColor: string
  bottomRightColor: string
}

type CinematicSamplePoint = {
  id: string
  side: Side
  x: number
  y: number
  color: string
}

type CinematicStatePayload = {
  enabled: boolean
  mode: CinematicMode
  centerColor: string
  leftColor: string
  rightColor: string
  topColor: string
  bottomColor: string
  topLeftColor: string
  topRightColor: string
  bottomLeftColor: string
  bottomRightColor: string
  samplePoints: CinematicSamplePoint[]
  sourceWidth: number
  sourceHeight: number
}

type QualityOption = { value: string; label: string; note?: string }

function getImageMimeType(url: string) {
  const cleanUrl = url.split('?')[0].toLowerCase()
  if (cleanUrl.endsWith('.png')) return 'image/png'
  if (cleanUrl.endsWith('.webp')) return 'image/webp'
  if (cleanUrl.endsWith('.jpeg') || cleanUrl.endsWith('.jpg')) return 'image/jpeg'
  return 'image/jpeg'
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

const SAMPLE_INTERVAL_MS = 90
const SAMPLE_POINT_DISTANCE_PX = 110
const SAMPLE_EDGE_INSET_PX = 20
const SAMPLE_WINDOW_PX = 18

function getEvenPositions(length: number, inset: number, distance: number) {
  const safeLength = Math.max(1, length)
  const safeInset = Math.max(0, Math.min(inset, Math.floor(safeLength / 2) - 1))
  const start = safeInset
  const end = safeLength - safeInset
  const usable = Math.max(0, end - start)

  if (usable <= 1) return [safeLength / 2]

  const count = Math.max(2, Math.floor(usable / Math.max(8, distance)) + 1)
  const step = usable / (count - 1)
  return Array.from({ length: count }, (_, i) => start + i * step)
}

function buildPerimeterPoints(videoWidth: number, videoHeight: number) {
  const xs = getEvenPositions(videoWidth, SAMPLE_EDGE_INSET_PX, SAMPLE_POINT_DISTANCE_PX)
  const ys = getEvenPositions(videoHeight, SAMPLE_EDGE_INSET_PX, SAMPLE_POINT_DISTANCE_PX)

  const points: Array<{ side: Side; x: number; y: number }> = []

  xs.forEach((x) => points.push({ side: 'top', x, y: ys[0] }))
  for (let i = 1; i < ys.length - 1; i++) points.push({ side: 'right', x: xs[xs.length - 1], y: ys[i] })
  xs.slice().reverse().forEach((x) => points.push({ side: 'bottom', x, y: ys[ys.length - 1] }))
  for (let i = ys.length - 2; i > 0; i--) points.push({ side: 'left', x: xs[0], y: ys[i] })

  return points.map((p, i) => ({ id: `${p.side}-${i}`, ...p }))
}

type Side = 'top' | 'right' | 'bottom' | 'left'

function parseRgb(color: string) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!m) return { r: 40, g: 40, b: 40 }
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) }
}

function toRgb(r: number, g: number, b: number) {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
}

function mixRgb(a: string, b: string, ratio = 0.5) {
  const ca = parseRgb(a)
  const cb = parseRgb(b)
  const w = Math.max(0, Math.min(1, ratio))
  return toRgb(ca.r * (1 - w) + cb.r * w, ca.g * (1 - w) + cb.g * w, ca.b * (1 - w) + cb.b * w)
}


export default function StreamUrlLocalPlayerShort({
  videoSlug,
  backendUrl = config.apiBaseUrl,
  poster,
  title,
  artist,
  channelAvatar,
  initialTime,
  onAspectRatioChange,
  onCinematicStateChange,
  onTimeUpdate,
  onPause,
  onSeeked,
  onEnded,
}: StreamUrlLocalPlayerProps) {
  const { videoRef, register: registerPersistentPlayer } = usePersistentSeriePlayer()
  const containerRef = useRef<HTMLDivElement>(null)
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cinematicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cinematicPointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const cinematicSourceSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const autoplayAttemptedRef = useRef(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [videoInfo, setVideoInfo] = useState<VideoInfoLocal | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isPictureInPicture, setIsPictureInPicture] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const [streamUrl, setStreamUrl] = useState('')
  const [sourceAspectRatio, setSourceAspectRatio] = useState('16 / 9')
  const [videoHeight, setVideoHeight] = useState(0)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [playbackDuration, setPlaybackDuration] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [showControls, setShowControls] = useState(true)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsView, setSettingsView] = useState<SettingsView>('main')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [selectedQuality, setSelectedQuality] = useState('auto')
  const [cinematicMode, setCinematicMode] = useState<CinematicMode>('off')

  const [cinematicSamplePoints, setCinematicSamplePoints] = useState<CinematicSamplePoint[]>([])
  const [cinematicSourceSize, setCinematicSourceSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  
  const [cinematicPalette, setCinematicPalette] = useState<CinematicPalette>({
    centerColor: 'rgb(40, 40, 40)',
    leftColor: 'rgb(40, 40, 40)',
    rightColor: 'rgb(40, 40, 40)',
    topColor: 'rgb(40, 40, 40)',
    bottomColor: 'rgb(40, 40, 40)',
    topLeftColor: 'rgb(40, 40, 40)',
    topRightColor: 'rgb(40, 40, 40)',
    bottomLeftColor: 'rgb(40, 40, 40)',
    bottomRightColor: 'rgb(40, 40, 40)',
  })
  const cinematicPaletteRef = useRef<CinematicPalette>({
    centerColor: 'rgb(40, 40, 40)',
    leftColor: 'rgb(40, 40, 40)',
    rightColor: 'rgb(40, 40, 40)',
    topColor: 'rgb(40, 40, 40)',
    bottomColor: 'rgb(40, 40, 40)',
    topLeftColor: 'rgb(40, 40, 40)',
    topRightColor: 'rgb(40, 40, 40)',
    bottomLeftColor: 'rgb(40, 40, 40)',
    bottomRightColor: 'rgb(40, 40, 40)',
  })
  const [annotationCardsEnabled, setAnnotationCardsEnabled] = useState(true)
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null)
  const [sleepTimerEndAt, setSleepTimerEndAt] = useState<number | null>(null)
  const [posterLoadFailed, setPosterLoadFailed] = useState(false)
  const [generatedPoster, setGeneratedPoster] = useState<string | null>(null)
  const [forceVideoPosterOverlay, setForceVideoPosterOverlay] = useState(false)
  const [awaitingVideoPlayIntent, setAwaitingVideoPlayIntent] = useState(false)

  const displayTitle = title || videoInfo?.title || 'Reproduciendo ahora'
  const displayArtist = artist || 'Canal'
  const cinematicEnabled = cinematicMode !== 'off'
  const effectivePoster = !posterLoadFailed && poster ? poster : undefined
  const logThumb = (...args: unknown[]) => console.log('[thumb-flow][stream]', ...args)

  const qualityOptions = useMemo<QualityOption[]>(() => {
    const options: QualityOption[] = [{ value: 'auto', label: 'Automatica', note: 'Se adapta a red y dispositivo' }]
    const available = [2160, 1440, 1080, 720, 480, 360, 240, 144].filter((q) => (videoHeight ? q <= videoHeight : q <= 1080))
    available.forEach((q) => options.push({ value: `${q}p`, label: `${q}p` }))
    if (videoHeight) options.unshift({ value: 'original', label: `Original (${videoHeight}p)`, note: 'Fuente local MP4' })
    return options
  }, [videoHeight])

  const sleepTimerLabel = useMemo(() => {
    if (!sleepTimerMinutes || !sleepTimerEndAt) return 'Desactivado'
    const remainingMs = Math.max(0, sleepTimerEndAt - Date.now())
    return `${Math.ceil(remainingMs / 60000)} min restantes`
  }, [sleepTimerMinutes, sleepTimerEndAt, playbackTime])

  const cinematicModeLabel = useMemo(() => {
    if (cinematicMode === 'off') return 'Desactivado'
    if (cinematicMode === 'segmentado') return 'Segmentado'
    if (cinematicMode === 'pegado') return 'Pegado'
    return 'Anillo'
  }, [cinematicMode])

  const annotationVisible = annotationCardsEnabled
  const activeVideoAspectRatio = sourceAspectRatio
  const isPortraitVideo = useMemo(() => {
    const parts = sourceAspectRatio.split('/').map((part) => Number(part.trim()))
    if (parts.length !== 2 || !parts[0] || !parts[1]) return true
    return parts[0] <= parts[1]
  }, [sourceAspectRatio])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const ua = navigator.userAgent || ''
    const uaMobileOrTablet = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)
    const pointerCoarse = window.matchMedia('(pointer: coarse)').matches
    const smallScreen = window.matchMedia('(max-width: 1024px)').matches
    const mobileOrTablet = uaMobileOrTablet || (pointerCoarse && smallScreen)
    if (mobileOrTablet) setCinematicMode('off')
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const setupVideo = async () => {
      try {
        setLoading(true)
        setError(null)
        const { info, streamUrl } = await loadShortStreamInfo<VideoInfoLocal>(
          videoSlug,
          backendUrl,
          controller.signal,
        )
        if (controller.signal.aborted) return
        setVideoInfo(info)
        setStreamUrl(streamUrl)
      } catch (err) {
        if (!controller.signal.aborted) {
          notifyShortStreamError(
            'No se pudo cargar el stream del Short',
            err,
            `${getLocalVideoStreamUrl(videoSlug, backendUrl)}/info`,
          )
          setError(err instanceof Error ? err.message : 'Error desconocido')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void setupVideo()
    return () => controller.abort()
  }, [videoSlug, backendUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl) return
    return listenForShortMediaErrors(video, streamUrl, 'Error reproduciendo el Short')
  }, [streamUrl])

  useEffect(() => {
    if (!streamUrl || !videoInfo) return
    registerPersistentPlayer({
      id: videoSlug,
      href: `/shorts/${videoSlug}`,
      src: streamUrl,
      title: title || videoInfo.title,
      subtitle: artist || 'Short',
      layout: 'portrait',
      poster: effectivePoster,
      loop: true,
      autoplay: true,
    })
  }, [artist, effectivePoster, registerPersistentPlayer, streamUrl, title, videoInfo, videoSlug])

  useEffect(() => {
    autoplayAttemptedRef.current = false
  }, [videoSlug, streamUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl || autoplayAttemptedRef.current) return

    autoplayAttemptedRef.current = true

    const tryAutoplay = async () => {
      try {
        await video.play()
        logThumb('autoplay success with sound', { videoSlug })
        return
      } catch {
        logThumb('autoplay with sound blocked, retry muted', { videoSlug })
      }

      try {
        video.muted = true
        setMuted(true)
        await video.play()
        setForceVideoPosterOverlay(false)
        setAwaitingVideoPlayIntent(false)
        logThumb('autoplay success muted', { videoSlug })
      } catch {
        logThumb('autoplay blocked completely', { videoSlug })
      }
    }

    void tryAutoplay()
  }, [streamUrl, videoSlug])

  useEffect(() => {
    setPosterLoadFailed(false)
    setGeneratedPoster(null)
    logThumb('poster props reset', { videoSlug, hasPosterProp: Boolean(poster) })
  }, [poster, videoSlug])

  useEffect(() => {
    if (!poster) {
      setPosterLoadFailed(false)
      logThumb('no poster prop yet; waiting for parent resolved poster (api/cache)', { videoSlug })
      return
    }

    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (!cancelled) setPosterLoadFailed(false)
      logThumb('poster prop loaded OK', { videoSlug })
    }
    image.onerror = () => {
      if (!cancelled) setPosterLoadFailed(true)
      logThumb('poster prop failed, will try canvas fallback', { videoSlug })
    }
    image.src = poster

    return () => {
      cancelled = true
    }
  }, [poster])

  useEffect(() => {
    if (!streamUrl || !posterLoadFailed || generatedPoster) return

    let cancelled = false
    const tempVideo = document.createElement('video')
    tempVideo.preload = 'metadata'
    tempVideo.crossOrigin = 'anonymous'
    tempVideo.muted = true
    tempVideo.playsInline = true
    tempVideo.src = streamUrl

    const cleanup = () => {
      tempVideo.removeAttribute('src')
      tempVideo.load()
    }

    const onLoadedData = () => {
      const targetTime = Number.isFinite(tempVideo.duration) && tempVideo.duration > 0
        ? Math.min(2, Math.max(0, tempVideo.duration * 0.25))
        : 2
      tempVideo.currentTime = targetTime
    }

    const onSeeked = () => {
      try {
        if (!tempVideo.videoWidth || !tempVideo.videoHeight) return
        const canvas = document.createElement('canvas')
        canvas.width = tempVideo.videoWidth
        canvas.height = tempVideo.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height)
        const thumb = canvas.toDataURL('image/jpeg', 0.85)
        if (!cancelled) {
          setGeneratedPoster(thumb)
          logThumb('canvas fallback generated in player', { videoSlug, length: thumb.length })
        }
      } catch {
        // Ignore canvas/CORS read errors and keep visual fallback.
        logThumb('canvas fallback failed in player', { videoSlug })
      } finally {
        cleanup()
      }
    }

    const onError = () => {
      logThumb('temp video error in player fallback', { videoSlug })
      cleanup()
    }

    tempVideo.addEventListener('loadeddata', onLoadedData, { once: true })
    tempVideo.addEventListener('seeked', onSeeked, { once: true })
    tempVideo.addEventListener('error', onError, { once: true })
    tempVideo.load()

    return () => {
      cancelled = true
      tempVideo.removeEventListener('loadeddata', onLoadedData)
      tempVideo.removeEventListener('seeked', onSeeked)
      tempVideo.removeEventListener('error', onError)
      cleanup()
    }
  }, [streamUrl, posterLoadFailed, generatedPoster])

  useEffect(() => {
    const handleFullscreenChange = () => {
      const current = !!(document.fullscreenElement || (document as any).webkitFullscreenElement || (document as any).mozFullScreenElement || (document as any).msFullscreenElement)
      setIsFullscreen(current)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const supported = typeof document !== 'undefined'
      && 'pictureInPictureEnabled' in document
      && (document as any).pictureInPictureEnabled
      && !video.disablePictureInPicture
    setPipSupported(Boolean(supported))

    const onEnterPiP = () => setIsPictureInPicture(true)
    const onLeavePiP = () => setIsPictureInPicture(false)

    video.addEventListener('enterpictureinpicture', onEnterPiP)
    video.addEventListener('leavepictureinpicture', onLeavePiP)

    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPiP)
      video.removeEventListener('leavepictureinpicture', onLeavePiP)
    }
  }, [streamUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const update = () => {
      const { videoWidth, videoHeight: h } = video
      if (!videoWidth || !h) return
      setSourceAspectRatio(`${videoWidth} / ${h}`)
      setVideoHeight(h)
      onAspectRatioChange?.(videoWidth / h)
    }
    video.addEventListener('loadedmetadata', update)
    if (video.readyState >= 1) update()
    return () => video.removeEventListener('loadedmetadata', update)
  }, [onAspectRatioChange, streamUrl])

  // Set initial playback position from saved progress
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (initialTime === null || initialTime === undefined || initialTime <= 0) return

    const setInitialPosition = () => {
      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
        const targetTime = Math.min(initialTime, video.duration - 1)
        
        // Set flag BEFORE changing currentTime
        ;(video as any).__isSettingInitialPosition = true
        
        video.currentTime = targetTime
        console.log('[PROGRESO] Video iniciado en:', targetTime, 'segundos')
        
        // Reset flag after seeked event has had time to fire
        setTimeout(() => {
          ;(video as any).__isSettingInitialPosition = false
        }, 500)
      }
    }

    if (video.readyState >= 1) {
      setInitialPosition()
    } else {
      video.addEventListener('loadedmetadata', setInitialPosition, { once: true })
    }

    return () => {
      video.removeEventListener('loadedmetadata', setInitialPosition)
      delete (video as any).__isSettingInitialPosition
    }
  }, [initialTime, streamUrl])

  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return

    const artwork = effectivePoster
      ? [{ src: new URL(effectivePoster, window.location.origin).toString(), sizes: '512x512', type: getImageMimeType(effectivePoster) }]
      : []

    navigator.mediaSession.metadata = new MediaMetadata({
      title: title || videoInfo?.title || 'Video',
      artist: artist || 'Canal',
      album: 'YouTube',
      artwork,
    })
  }, [effectivePoster, title, artist, videoInfo?.title])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const sync = () => {
      const currentTime = video.currentTime || 0
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      setPlaybackTime(currentTime)
      setPlaybackDuration(duration)
      setVolume(video.volume)
      setMuted(video.muted)
      setIsPlaying(!video.paused && !video.ended)
      
      if (onTimeUpdate && duration > 0) {
        onTimeUpdate(currentTime, duration)
      }
    }

    const handlePause = () => {
      const currentTime = video.currentTime || 0
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      if (onPause && duration > 0) {
        onPause(currentTime, duration)
      }
    }

    const handleSeeked = () => {
      // Check if this is the automatic initial position seek
      if ((video as any).__isSettingInitialPosition === true) {
        console.log('[PROGRESO] Ignorando seeked automático (posición inicial)')
        return
      }
      
      const currentTime = video.currentTime || 0
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      if (onSeeked && duration > 0) {
        console.log('[PROGRESO] Seeked manual detectado en:', currentTime, 'segundos')
        onSeeked(currentTime, duration)
      }
    }

    const handleEnded = () => {
      const currentTime = video.currentTime || 0
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      if (onEnded && duration > 0) {
        onEnded(currentTime, duration)
      }
    }

    const events = ['timeupdate', 'durationchange', 'volumechange', 'play', 'loadedmetadata'] as const
    events.forEach((eventName) => video.addEventListener(eventName, sync))
    
    video.addEventListener('pause', handlePause)
    video.addEventListener('seeked', handleSeeked)
    video.addEventListener('ended', handleEnded)
    
    sync()

    return () => {
      events.forEach((eventName) => video.removeEventListener(eventName, sync))
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('seeked', handleSeeked)
      video.removeEventListener('ended', handleEnded)
    }
  }, [streamUrl, onTimeUpdate, onPause, onSeeked, onEnded])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.playbackRate = playbackRate
  }, [playbackRate, streamUrl])

  useEffect(() => {
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)

    if (!isPlaying) {
      setShowControls(true)
      return
    }

    hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 3000)

    return () => {
      if (hideControlsTimerRef.current) {
        clearTimeout(hideControlsTimerRef.current)
        hideControlsTimerRef.current = null
      }
    }
  }, [isPlaying])

  useEffect(() => {
    if (!sleepTimerMinutes || !sleepTimerEndAt) return
    const remaining = sleepTimerEndAt - Date.now()

    if (remaining <= 0) {
      videoRef.current?.pause()
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
      return
    }

    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current)

    sleepTimerRef.current = setTimeout(() => {
      videoRef.current?.pause()
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
    }, remaining)

    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current)
    }
  }, [sleepTimerMinutes, sleepTimerEndAt])

  useEffect(() => {
    if (cinematicIntervalRef.current) {
      clearInterval(cinematicIntervalRef.current)
      cinematicIntervalRef.current = null
    }

    if (!cinematicEnabled) return

    const video = videoRef.current
    if (!video) return

    const canvas = document.createElement('canvas')

    const sample = () => {
      try {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return

        const sourceW = video.videoWidth
        const sourceH = video.videoHeight

        if (cinematicSourceSizeRef.current.w !== sourceW || cinematicSourceSizeRef.current.h !== sourceH) {
          cinematicSourceSizeRef.current = { w: sourceW, h: sourceH }
          setCinematicSourceSize({ w: sourceW, h: sourceH })
          cinematicPointsRef.current = buildPerimeterPoints(sourceW, sourceH)
        }

        const targetWidth = 128
        canvas.width = targetWidth
        canvas.height = Math.max(24, Math.round((sourceH / sourceW) * targetWidth))

        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data

        const scaleX = (canvas.width - 1) / Math.max(1, sourceW - 1)
        const scaleY = (canvas.height - 1) / Math.max(1, sourceH - 1)
        const radius = Math.max(1, Math.round((SAMPLE_WINDOW_PX / Math.max(1, sourceW)) * canvas.width))

        const pointsWithColors = cinematicPointsRef.current.map((point) => {
          const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(point.x * scaleX)))
          const cy = Math.max(0, Math.min(canvas.height - 1, Math.round(point.y * scaleY)))

          const xStart = Math.max(0, cx - radius)
          const xEnd = Math.min(canvas.width - 1, cx + radius)
          const yStart = Math.max(0, cy - radius)
          const yEnd = Math.min(canvas.height - 1, cy + radius)

          let r = 0
          let g = 0
          let b = 0
          let c = 0

          for (let y = yStart; y <= yEnd; y++) {
            for (let x = xStart; x <= xEnd; x++) {
              const i = (y * canvas.width + x) * 4
              r += data[i]
              g += data[i + 1]
              b += data[i + 2]
              c++
            }
          }

          return {
            ...point,
            color: c > 0 ? toRgb(r / c, g / c, b / c) : 'rgb(40, 40, 40)',
          }
        })

        setCinematicSamplePoints(pointsWithColors)

        const avgSide = (side: Side) => {
          const sidePoints = pointsWithColors.filter((p) => p.side === side)
          if (sidePoints.length === 0) return 'rgb(40, 40, 40)'
          let r = 0
          let g = 0
          let b = 0
          sidePoints.forEach((p) => {
            const c = parseRgb(p.color)
            r += c.r
            g += c.g
            b += c.b
          })
          return toRgb(r / sidePoints.length, g / sidePoints.length, b / sidePoints.length)
        }

        const centerColor = (() => {
          let r = 0
          let g = 0
          let b = 0
          if (pointsWithColors.length === 0) return 'rgb(40, 40, 40)'
          pointsWithColors.forEach((p) => {
            const c = parseRgb(p.color)
            r += c.r
            g += c.g
            b += c.b
          })
          return toRgb(r / pointsWithColors.length, g / pointsWithColors.length, b / pointsWithColors.length)
        })()

        const leftColor = avgSide('left')
        const rightColor = avgSide('right')
        const topColor = avgSide('top')
        const bottomColor = avgSide('bottom')

        const nextPalette: CinematicPalette = {
          centerColor,
          leftColor,
          rightColor,
          topColor,
          bottomColor,
          topLeftColor: mixRgb(topColor, leftColor, 0.5),
          topRightColor: mixRgb(topColor, rightColor, 0.5),
          bottomLeftColor: mixRgb(bottomColor, leftColor, 0.5),
          bottomRightColor: mixRgb(bottomColor, rightColor, 0.5),
        }

        setCinematicPalette(nextPalette)
        cinematicPaletteRef.current = nextPalette
      } catch {
        // CORS pixel read blocked
      }
    }

    sample()
    cinematicIntervalRef.current = setInterval(sample, SAMPLE_INTERVAL_MS)

    return () => {
      if (cinematicIntervalRef.current) clearInterval(cinematicIntervalRef.current)
    }
  }, [cinematicEnabled])

  useEffect(() => {
    onCinematicStateChange?.({
      ...cinematicPalette,
      enabled: cinematicEnabled,
      mode: cinematicMode,
    })
  }, [cinematicEnabled, cinematicMode, cinematicPalette, onCinematicStateChange])

  const togglePlayPause = async () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused || video.ended) {
      setForceVideoPosterOverlay(false)
      setAwaitingVideoPlayIntent(false)
      logThumb('video play intent detected; hide poster overlay', { videoSlug, time: video.currentTime })
      await video.play()
    } else {
      video.pause()
      logThumb('video paused', { videoSlug, time: video.currentTime })
    }
  }

  const handleSeekChange = (value: string) => {
    const video = videoRef.current
    if (!video) return
    setForceVideoPosterOverlay(false)
    setAwaitingVideoPlayIntent(false)
    video.currentTime = Number.isFinite(Number(value)) ? Number(value) : 0
    setPlaybackTime(video.currentTime)
  }

  const handleVolumeChange = (value: string) => {
    const video = videoRef.current
    if (!video) return
    const nextVolume = Math.max(0, Math.min(1, Number(value)))
    video.volume = nextVolume
    video.muted = nextVolume === 0
    setVolume(nextVolume)
    setMuted(video.muted)
  }

  const toggleMute = () => {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setMuted(video.muted)
  }

  const toggleFullscreen = async () => {
    const container = containerRef.current
    if (!container) return
    if (!document.fullscreenElement) await container.requestFullscreen()
    else await document.exitFullscreen()
  }

  const togglePictureInPicture = async () => {
    const video = videoRef.current
    if (!video || !pipSupported) return

    try {
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture()
      } else {
        await video.requestPictureInPicture()
      }
    } catch {
      // PiP can fail due to browser policy or unsupported environment.
    }
  }

  const handlePointerMove = () => {
    setShowControls(true)
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    if (isPlaying) hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 3000)
  }

  const handlePointerLeave = () => {
    if (!isPlaying) return
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 900)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const key = event.key.toLowerCase()
      const isSpace = event.code === 'Space' || event.key === ' '
      const isK = key === 'k'
      const isF = key === 'f'
      if (isSpace || isK) {
        event.preventDefault()
        void togglePlayPause()
        return
      }
      if (isF) {
        event.preventDefault()
        void toggleFullscreen()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [togglePlayPause, toggleFullscreen])

  useEffect(() => {
    if (isPlaying) setForceVideoPosterOverlay(false)
  }, [isPlaying])

  useEffect(() => {
    logThumb('overlay state', {
      videoSlug,
      isPlaying,
      awaitingVideoPlayIntent,
      forceVideoPosterOverlay,
      hasEffectivePoster: Boolean(effectivePoster),
      posterLoadFailed,
      hasGeneratedPoster: Boolean(generatedPoster),
    })
  }, [isPlaying, awaitingVideoPlayIntent, forceVideoPosterOverlay, effectivePoster, posterLoadFailed, generatedPoster, videoSlug])

  const configureSleepTimer = (minutes: number | null) => {
    if (minutes == null) {
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
      return
    }
    setSleepTimerMinutes(minutes)
    setSleepTimerEndAt(Date.now() + minutes * 60_000)
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[320px] sm:min-h-[400px] gap-4">
        <div className="animate-spin rounded-full h-14 w-14 border-b-2 border-green-600" />
        <p className="text-sm sm:text-base text-gray-300">Configurando streaming desde servidor local...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
        <p className="font-semibold text-red-800 mb-1">Error al cargar el video local</p>
        <p className="text-red-600 text-sm">{error}</p>
        <p className="text-gray-500 text-xs mt-2">El video puede no estar almacenado en la carpeta local del servidor.</p>
      </div>
    )
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: sliderStyles }} />
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden bg-transparent transition-[background,box-shadow] duration-300"
        style={cinematicEnabled ? {
          background: '#000',
        } : undefined}
      >

        {/* Controles superiores estilo YouTube Shorts */}
        <div className={`absolute left-0 right-0 top-0 z-30 flex items-center justify-end px-4 py-3 transition-opacity duration-300 ${!showControls ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <div className="flex items-center gap-3">
            <button onClick={togglePlayPause} className="flex h-10 w-10 items-center justify-center text-white transition hover:bg-white/10 rounded-full">
              {isPlaying ? <Pause className="h-6 w-6" fill="white" /> : <Play className="h-6 w-6 ml-0.5" fill="white" />}
            </button>
            <button onClick={toggleMute} className="flex h-10 w-10 items-center justify-center text-white transition hover:bg-white/10 rounded-full">
              {muted || volume === 0 ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
            </button>
            <button className="flex h-10 w-10 items-center justify-center text-white transition hover:bg-white/10 rounded-full">
              <Subtitles className="h-6 w-6" />
            </button>
            <button onClick={() => { setSettingsView('main'); setSettingsOpen((p) => !p) }} className="flex h-10 w-10 items-center justify-center text-white transition hover:bg-white/10 rounded-full">
              <MoreVertical className="h-6 w-6" />
            </button>
            <button onClick={toggleFullscreen} className="flex h-10 w-10 items-center justify-center text-white transition hover:bg-white/10 rounded-full">
              {isFullscreen ? <Minimize2 className="h-6 w-6" /> : <Maximize2 className="h-6 w-6" />}
            </button>
          </div>
        </div>

        <div
          className="relative flex items-center justify-center bg-black"
          style={isFullscreen ? { display: 'flex', height: '100%' } : { display: 'flex', height: '100%', width: '100%' }}
          onMouseMove={handlePointerMove}
          onMouseLeave={handlePointerLeave}
          onTouchStart={handlePointerMove}
        >
          <div className={`relative mx-auto flex w-full items-center justify-center ${isFullscreen ? 'h-full max-w-none' : 'h-full max-w-full'}`}>
            <div
              className="relative overflow-hidden bg-black"
              style={{ 
                width: '100%',
                maxWidth: '100%',
                height: '100%',
                aspectRatio: activeVideoAspectRatio
              }}
            >
              {/* Gradientes sutiles para controles */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-black/70 via-black/30 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-32 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

              <div id="persistent-player-slot" className="h-full w-full bg-black" onClick={() => void togglePlayPause()} aria-label="Reproductor de Short" />
              {(effectivePoster || generatedPoster) && (forceVideoPosterOverlay || awaitingVideoPlayIntent) && (
                <div className="pointer-events-none absolute inset-0 z-[5]">
                  <img src={effectivePoster || generatedPoster || ''} alt={`Miniatura de ${displayTitle}`} className="h-full w-full object-contain" />
                </div>
              )}

              {/* Barra de progreso en la parte superior estilo Instagram */}
              <div className="absolute inset-x-0 top-0 z-20 px-1 pt-1">
                <div className="relative h-0.5 bg-white/30 rounded-full">
                  <div 
                    className="absolute left-0 top-0 h-full bg-white rounded-full transition-all duration-100"
                    style={{ width: `${(playbackTime / (playbackDuration || 1)) * 100}%` }}
                  />
                </div>
              </div>

              {/* Información del canal en la parte inferior izquierda estilo Instagram */}
              <div className="absolute left-0 bottom-0 z-20 px-4 pb-4 max-w-[75%]">
                <div className="flex items-center gap-3 mb-2">
                  {/* Avatar del canal */}
                  <div className="h-9 w-9 rounded-full overflow-hidden border-2 border-white/80 flex-shrink-0">
                    {channelAvatar ? (
                      <img src={channelAvatar} alt={displayArtist} className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                        <span className="text-white text-sm font-bold">
                          {displayArtist.slice(0, 1).toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>
                  {/* Nombre del canal */}
                  <span className="text-white font-semibold text-sm drop-shadow-lg">{displayArtist}</span>
                  {/* Icono de música */}
                  <div className="flex items-center gap-1">
                    <svg className="h-3 w-3 text-white" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                    </svg>
                  </div>
                </div>
                {/* Título/descripción */}
                <p className="text-white text-sm drop-shadow-lg line-clamp-2">
                  {displayTitle}
                </p>
              </div>

              {/* Controles en la parte inferior derecha estilo Instagram */}
              <div className="absolute right-0 bottom-0 z-20 px-4 pb-4 flex flex-col items-center gap-4">
                {/* Botón de volumen */}
                <button 
                  onClick={toggleMute} 
                  className="flex h-10 w-10 items-center justify-center text-white drop-shadow-lg"
                >
                  {muted || volume === 0 ? (
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>
                    </svg>
                  ) : (
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          {settingsOpen && showControls && (
            <div className="absolute right-2 sm:right-4 bottom-14 sm:bottom-16 z-40 w-[min(calc(100%-1rem),280px)] sm:w-[min(calc(100%-1.5rem),320px)] max-h-[calc(100%-4.5rem)] overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-[rgba(28,28,28,0.70)] p-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-[20px]">
              {settingsView !== 'main' && <button onClick={() => setSettingsView('main')} className="mb-1 flex w-full items-center gap-2 rounded-lg px-3.5 py-2 text-sm hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><ChevronLeft className="h-4 w-4" />Volver</button>}

              {settingsView === 'main' && (
                <div className="space-y-1">
                  <button onClick={() => setSettingsView('cinematic')} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><Sparkles className="h-4 w-4" /><div className="flex-1 text-left"><p className="text-sm font-medium">Iluminacion cinematografica</p><p className="text-xs text-zinc-400">Ajusta estilo del ambiente</p></div><span className={`rounded-full px-2 py-0.5 text-xs ${cinematicEnabled ? 'bg-emerald-500/30 text-emerald-200' : 'bg-zinc-700 text-zinc-300'}`}>{cinematicModeLabel}</span><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
                  <button onClick={() => setAnnotationCardsEnabled((v) => !v)} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><StickyNote className="h-4 w-4" /><div className="flex-1 text-left"><p className="text-sm font-medium">Anotaciones / tarjetas</p><p className="text-xs text-zinc-400">Muestra tarjeta dinamica del canal</p></div><span className={`rounded-full px-2 py-0.5 text-xs ${annotationCardsEnabled ? 'bg-emerald-500/30 text-emerald-200' : 'bg-zinc-700 text-zinc-300'}`}>{annotationCardsEnabled ? 'Activadas' : 'Desactivadas'}</span></button>
                  <button onClick={() => setSettingsView('timer')} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><Moon className="h-4 w-4" /><div className="flex-1 text-left"><p className="text-sm font-medium">Temporizador de apagado</p><p className="text-xs text-zinc-400">{sleepTimerLabel}</p></div><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
                  <button onClick={() => setSettingsView('speed')} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><Gauge className="h-4 w-4" /><div className="flex-1 text-left"><p className="text-sm font-medium">Velocidad de reproduccion</p><p className="text-xs text-zinc-400">{playbackRate}x</p></div><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
                  <button onClick={() => setSettingsView('quality')} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><Clapperboard className="h-4 w-4" /><div className="flex-1 text-left"><p className="text-sm font-medium">Calidad</p><p className="text-xs text-zinc-400">{selectedQuality === 'auto' ? 'Automatica' : selectedQuality}</p></div><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
                </div>
              )}

              {settingsView === 'timer' && [null,5,10,15,30,45,60].map((m) => {
                const active = m === sleepTimerMinutes || (m == null && sleepTimerMinutes == null)
                return <button key={m == null ? 'off' : m} onClick={() => { configureSleepTimer(m); setSettingsView('main') }} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><TimerReset className="h-4 w-4" /><span className="flex-1 text-left text-sm">{m == null ? 'Desactivado' : `${m} minutos`}</span>{active && <Check className="h-4 w-4 text-emerald-300" />}</button>
              })}

              {settingsView === 'speed' && [0.25,0.5,0.75,1,1.25,1.5,1.75,2].map((rate) => (
                <button key={rate} onClick={() => { setPlaybackRate(rate); setSettingsView('main') }} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><span className="flex-1 text-left text-sm">{rate}x</span>{rate === playbackRate && <Check className="h-4 w-4 text-emerald-300" />}</button>
              ))}

              {settingsView === 'cinematic' && [
                { value: 'off', label: 'Desactivado', note: 'Sin iluminacion cinematografica' },
                { value: 'segmentado', label: 'Segmentado', note: 'Bandas laterales marcadas' },
                { value: 'anillo', label: 'Anillo', note: 'Rodea todo el reproductor' },
                { value: 'pegado', label: 'Pegado', note: 'Pegado a los bordes del video' },
              ].map((option) => (
                <button key={option.value} onClick={() => { setCinematicMode(option.value as CinematicMode); setSettingsView('main') }} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><div className="flex-1 text-left"><p className="text-sm">{option.label}</p><p className="text-[11px] text-zinc-400">{option.note}</p></div>{cinematicMode === option.value && <Check className="h-4 w-4 text-emerald-300" />}</button>
              ))}

              {settingsView === 'quality' && (
                <>
                  {qualityOptions.map((q) => (
                    <button key={q.value} onClick={() => { setSelectedQuality(q.value); setSettingsView('main') }} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors"><div className="flex-1 text-left"><p className="text-sm">{q.label}</p>{q.note && <p className="text-[11px] text-zinc-400">{q.note}</p>}</div>{selectedQuality === q.value && <Check className="h-4 w-4 text-emerald-300" />}</button>
                  ))}
                  <p className="px-3 pt-1 text-[11px] text-zinc-400">En stream local MP4 normalmente hay una calidad real. Esta opcion guarda tu preferencia.</p>
                </>
              )}
            </div>
          )}
        </div>

      </div>
    </>
  )
}





















