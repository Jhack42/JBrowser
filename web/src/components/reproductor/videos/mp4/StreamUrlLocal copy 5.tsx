'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Gauge,
  Headphones,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  StickyNote,
  TimerReset,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { usePersistentSeriePlayer } from '@/components/reproductor/serie/PersistentSeriePlayerProvider'
import { config } from '@/lib/config'
import { getVideoChapterAtTime, parseVideoChapters, type VideoChapter } from '@/lib/video-chapters'

const AUDIO_COORDINATION_STORAGE_KEY = 'youtube:audio-coordination'
const AUDIO_COORDINATION_EVENT = 'youtube:audio-coordination-change'
const WATCH_SOUND_NAVIGATION_KEY = 'youtube:watch-navigation-with-sound'

function hasCardWithAudio(value: unknown) {
  if (!value || typeof value !== 'object') return false
  const cards = (value as { cards?: Record<string, { video?: boolean; audio?: boolean }> }).cards
  return Object.values(cards || {}).some((card) => card.video === true && card.audio === true)
}

type BufferedRange = { start: number; end: number }

function getTimelineBackground(
  currentTime: number,
  duration: number,
  bufferedRanges: BufferedRange[],
  remainingColor: string,
) {
  const safeDuration = duration > 0 && Number.isFinite(duration) ? duration : 1
  const playedPercent = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100))
  const ranges = bufferedRanges.map(({ start, end }) => ({
    start: Math.min(100, Math.max(0, (start / safeDuration) * 100)),
    end: Math.min(100, Math.max(0, (end / safeDuration) * 100)),
  }))
  const boundaries = new Set([0, playedPercent, 100])
  ranges.forEach(({ start, end }) => {
    if (end > start) {
      boundaries.add(start)
      boundaries.add(end)
    }
  })

  const points = [...boundaries].sort((first, second) => first - second)
  const stops: string[] = []
  points.slice(0, -1).forEach((start, index) => {
    const end = points[index + 1]
    const midpoint = (start + end) / 2
    const isBuffered = ranges.some((range) => midpoint >= range.start && midpoint <= range.end)
    const color = midpoint <= playedPercent ? '#ef4444' : isBuffered ? 'rgba(255,255,255,0.68)' : remainingColor
    stops.push(`${color} ${start}%`, `${color} ${end}%`)
  })

  return `linear-gradient(to right, ${stops.join(', ')})`
}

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
  theaterMode?: boolean
  initialTime?: number | null
  onToggleTheaterMode?: () => void
  onCinematicStateChange?: (state: CinematicStatePayload) => void
  onAspectRatioChange?: (aspectRatio: number) => void
  description?: string | null
  onTimeUpdate?: (currentTime: number, duration: number) => void
  onPause?: (currentTime: number, duration: number) => void
  onSeeked?: (currentTime: number, duration: number) => void
  onEnded?: (currentTime: number, duration: number) => void
  isPlaylist?: boolean
  isLastVideoInPlaylist?: boolean
  autoplayNext?: boolean
  onAutoplayToggle?: (enabled: boolean) => void
}

interface VideoInfoLocal {
  success: boolean
  title: string
  description: string
  duration: number
  fileSizeFormatted: string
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

function waitForMetadata(element: HTMLMediaElement) {
  if (element.readyState >= 1) return Promise.resolve()
  return new Promise<void>((resolve) => {
    const onLoadedMetadata = () => {
      element.removeEventListener('loadedmetadata', onLoadedMetadata)
      resolve()
    }
    element.addEventListener('loadedmetadata', onLoadedMetadata, { once: true })
  })
}

function formatClock(totalSeconds: number) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00'
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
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


export default function StreamUrlLocalPlayer({
  videoSlug,
  backendUrl = config.apiBaseUrl,
  poster,
  title,
  artist,
  channelAvatar,
  theaterMode = false,
  initialTime,
  onToggleTheaterMode,
  onCinematicStateChange,
  onAspectRatioChange,
  description,
  onTimeUpdate,
  onPause,
  onSeeked,
  onEnded,
  isPlaylist,
  isLastVideoInPlaylist,
  autoplayNext,
  onAutoplayToggle,
}: StreamUrlLocalPlayerProps) {
  const { videoRef, register: persistentPlayerRegister, activateSound } = usePersistentSeriePlayer()
  const audioRef = useRef<HTMLAudioElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cinematicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cinematicPointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const cinematicSourceSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const autoplayAttemptedRef = useRef(false)
  const lateInitialSeekAppliedRef = useRef(false)
  const recommendationMuteRef = useRef(false)
  const mutedBeforeRecommendationRef = useRef(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [videoInfo, setVideoInfo] = useState<VideoInfoLocal | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isPictureInPicture, setIsPictureInPicture] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const [streamUrl, setStreamUrl] = useState('')
  const [mode, setMode] = useState<'video' | 'audio'>('video')
  const [switchingMode, setSwitchingMode] = useState(false)
  const [sourceAspectRatio, setSourceAspectRatio] = useState('16 / 9')
  const [sourceAspectLabel, setSourceAspectLabel] = useState('16:9')
  const [videoHeight, setVideoHeight] = useState(0)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [playbackDuration, setPlaybackDuration] = useState(0)
  const [hoveredTimeline, setHoveredTimeline] = useState<{ time: number; chapter: VideoChapter } | null>(null)
  const [bufferedRanges, setBufferedRanges] = useState<BufferedRange[]>([])
  const chapters = useMemo(
    () => parseVideoChapters(description, playbackDuration),
    [description, playbackDuration],
  )
  const currentChapter = getVideoChapterAtTime(chapters, playbackTime)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [showControls, setShowControls] = useState(true)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsView, setSettingsView] = useState<SettingsView>('main')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [selectedQuality, setSelectedQuality] = useState('auto')
  const [cinematicMode, setCinematicMode] = useState<CinematicMode>('anillo')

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
  const [localAutoplayEnabled, setLocalAutoplayEnabled] = useState(() => {
    if (typeof window === 'undefined') return true
    const saved = localStorage.getItem('yt_autoplay_enabled')
    return saved === null ? true : saved === 'true'
  })


  const getActiveMedia = () => (mode === 'audio' ? audioRef.current : videoRef.current)
  const displayTitle = title || videoInfo?.title || 'Reproduciendo ahora'
  const displayArtist = artist || 'Canal'
  const isAudioMode = mode === 'audio'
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

  const annotationVisible = mode === 'video' && annotationCardsEnabled
  const isTheaterMode = theaterMode
  const activeVideoAspectRatio = sourceAspectRatio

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
    const setupVideo = async () => {
      try {
        setLoading(true)
        setError(null)
        setMode('video')
        const infoResponse = await fetch(`${backendUrl}/api/streaming-local/videos/${videoSlug}/info`)
        if (!infoResponse.ok) throw new Error(`Error ${infoResponse.status}: ${infoResponse.statusText}`)
        const info: VideoInfoLocal = await infoResponse.json()
        if (!info.success) throw new Error(info.description || 'Error al obtener informacion del video')
        setVideoInfo(info)
        setStreamUrl(`${backendUrl}/api/streaming-local/videos/${videoSlug}`)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error desconocido')
      } finally {
        setLoading(false)
      }
    }
    setupVideo()
  }, [videoSlug, backendUrl])

  useEffect(() => {
    if (!streamUrl || !videoInfo) return
    persistentPlayerRegister({
      id: videoSlug,
      href: `/watch?v=${videoSlug}`,
      src: streamUrl,
      title: title || videoInfo.title,
      subtitle: artist || 'Video',
    })
  }, [artist, streamUrl, title, videoInfo, videoSlug])

  useEffect(() => {
    autoplayAttemptedRef.current = false
    lateInitialSeekAppliedRef.current = false
  }, [videoSlug, streamUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl || mode !== 'video' || autoplayAttemptedRef.current) return

    let cancelled = false
    const isSourceReady = () => video.dataset.persistentSource === streamUrl && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA

    const tryAutoplay = async () => {
      if (cancelled || autoplayAttemptedRef.current || !isSourceReady()) return
      autoplayAttemptedRef.current = true

      const returningFromPersistentMiniPlayer = video.dataset.persistentReturnHref === `/watch?v=${videoSlug}`
      if (video.dataset.persistentReturnHref && !returningFromPersistentMiniPlayer) {
        delete video.dataset.persistentReturnTime
        delete video.dataset.persistentReturnHref
      }
      if (!returningFromPersistentMiniPlayer && initialTime && initialTime > 0 && video.duration > 0) {
        const targetTime = Math.min(initialTime, video.duration - 1)
        ;(video as any).__isSettingInitialPosition = true
        video.currentTime = targetTime
        console.log('[PROGRESO] Autoplay: Posición inicial establecida antes de reproducir:', targetTime, 's')
        if (video.seeking) {
          await new Promise<void>((resolve) => video.addEventListener('seeked', () => resolve(), { once: true }))
        }
        ;(video as any).__isSettingInitialPosition = false
      }
      const clearPersistentReturn = () => {
        delete video.dataset.persistentReturnTime
        delete video.dataset.persistentReturnHref
      }

      const requestedSoundVideo = sessionStorage.getItem(WATCH_SOUND_NAVIGATION_KEY)
      sessionStorage.removeItem(WATCH_SOUND_NAVIGATION_KEY)
      const startMuted = returningFromPersistentMiniPlayer ? video.muted : requestedSoundVideo !== videoSlug
      video.muted = startMuted
      setMuted(startMuted)
      try {
        await video.play()
        if (cancelled) {
          video.pause()
          return
        }
        clearPersistentReturn()
        setForceVideoPosterOverlay(false)
        setAwaitingVideoPlayIntent(false)
        logThumb(startMuted ? 'autoplay success muted' : 'autoplay success with sound', { videoSlug })
      } catch {
        if (!cancelled) logThumb('muted autoplay blocked', { videoSlug })
        clearPersistentReturn()
      }
    }

    const handleCanPlay = () => void tryAutoplay()
    video.addEventListener('canplay', handleCanPlay)
    if (isSourceReady()) void tryAutoplay()

    return () => {
      cancelled = true
      video.removeEventListener('canplay', handleCanPlay)
    }
  }, [streamUrl, mode, videoSlug, initialTime])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl || mode !== 'video' || !autoplayAttemptedRef.current || lateInitialSeekAppliedRef.current) return
    if (initialTime == null || !Number.isFinite(initialTime) || initialTime <= 0) return
    if (video.dataset.persistentReturnHref === `/watch?v=${videoSlug}`) return

    const applyLateInitialPosition = () => {
      if (lateInitialSeekAppliedRef.current || !video.duration || !Number.isFinite(video.duration)) return
      const targetTime = Math.min(initialTime, video.duration - 1)
      if (video.currentTime < targetTime - 1) video.currentTime = targetTime
      lateInitialSeekAppliedRef.current = true
    }

    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) applyLateInitialPosition()
    else video.addEventListener('loadedmetadata', applyLateInitialPosition, { once: true })

    return () => video.removeEventListener('loadedmetadata', applyLateInitialPosition)
  }, [initialTime, mode, streamUrl, videoSlug])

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
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
      const d = gcd(videoWidth, h)
      setSourceAspectRatio(`${videoWidth} / ${h}`)
      setSourceAspectLabel(`${Math.round(videoWidth / d)}:${Math.round(h / d)}`)
      setVideoHeight(h)
      onAspectRatioChange?.(videoWidth / h)
    }
    video.addEventListener('loadedmetadata', update)
    if (video.readyState >= 1) update()
    return () => video.removeEventListener('loadedmetadata', update)
  }, [onAspectRatioChange, streamUrl])

  useEffect(() => {
    const active = getActiveMedia()
    if (!active) return

    const sync = () => {
      const currentTime = active.currentTime || 0
      const duration = Number.isFinite(active.duration) ? active.duration : 0
      setPlaybackTime(currentTime)
      setPlaybackDuration(duration)
      setVolume(active.volume)
      setMuted(active.muted)
      setIsPlaying(!active.paused && !active.ended)

      const nextBufferedRanges: BufferedRange[] = []
      for (let index = 0; index < active.buffered.length; index += 1) {
        const start = active.buffered.start(index)
        const end = active.buffered.end(index)
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
          nextBufferedRanges.push({ start, end })
        }
      }
      setBufferedRanges((currentRanges) => {
        const unchanged = currentRanges.length === nextBufferedRanges.length &&
          currentRanges.every((range, index) => range.start === nextBufferedRanges[index].start && range.end === nextBufferedRanges[index].end)
        return unchanged ? currentRanges : nextBufferedRanges
      })
      
      if (onTimeUpdate && duration > 0) {
        onTimeUpdate(currentTime, duration)
      }
    }

    const handlePause = () => {
      const currentTime = active.currentTime || 0
      const duration = Number.isFinite(active.duration) ? active.duration : 0
      if (onPause && duration > 0) {
        onPause(currentTime, duration)
      }
    }

    const handleSeeked = () => {
      // Check if this is the automatic initial position seek
      if ((active as any).__isSettingInitialPosition === true) {
        console.log('[PROGRESO] Ignorando seeked automático (posición inicial)')
        return
      }
      
      const currentTime = active.currentTime || 0
      const duration = Number.isFinite(active.duration) ? active.duration : 0
      if (onSeeked && duration > 0) {
        console.log('[PROGRESO] Seeked manual detectado en:', currentTime, 'segundos')
        onSeeked(currentTime, duration)
      }
    }

    const handleEnded = () => {
      const currentTime = active.currentTime || 0
      const duration = Number.isFinite(active.duration) ? active.duration : 0
      if (onEnded && duration > 0) {
        onEnded(currentTime, duration)
      }
    }

    const events = ['timeupdate', 'durationchange', 'volumechange', 'play', 'loadedmetadata', 'loadeddata', 'progress', 'canplay'] as const
    events.forEach((eventName) => active.addEventListener(eventName, sync))
    
    active.addEventListener('pause', handlePause)
    active.addEventListener('seeked', handleSeeked)
    active.addEventListener('ended', handleEnded)
    
    sync()

    return () => {
      events.forEach((eventName) => active.removeEventListener(eventName, sync))
      active.removeEventListener('pause', handlePause)
      active.removeEventListener('seeked', handleSeeked)
      active.removeEventListener('ended', handleEnded)
    }
  }, [mode, streamUrl, onTimeUpdate, onPause, onSeeked, onEnded])

  useEffect(() => {
    const syncMainAudio = (value: unknown) => {
      const media = getActiveMedia()
      if (!media) return

      if (hasCardWithAudio(value)) {
        if (recommendationMuteRef.current) return
        recommendationMuteRef.current = true
        mutedBeforeRecommendationRef.current = media.muted
        if (!media.muted) media.muted = true
        return
      }

      if (!recommendationMuteRef.current) return
      recommendationMuteRef.current = false
      if (!mutedBeforeRecommendationRef.current) media.muted = false
    }

    const handleCoordination = (event: Event) => {
      syncMainAudio((event as CustomEvent).detail)
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== AUDIO_COORDINATION_STORAGE_KEY) return
      try {
        syncMainAudio(event.newValue ? JSON.parse(event.newValue) : null)
      } catch {
        syncMainAudio(null)
      }
    }

    try {
      syncMainAudio(JSON.parse(localStorage.getItem(AUDIO_COORDINATION_STORAGE_KEY) || 'null'))
    } catch {
      syncMainAudio(null)
    }
    window.addEventListener(AUDIO_COORDINATION_EVENT, handleCoordination)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener(AUDIO_COORDINATION_EVENT, handleCoordination)
      window.removeEventListener('storage', handleStorage)
    }
  }, [mode, streamUrl])

  useEffect(() => {
    const video = videoRef.current
    const audio = audioRef.current
    if (!video || !audio) return
    video.playbackRate = playbackRate
    audio.playbackRate = playbackRate
  }, [playbackRate, streamUrl])

  useEffect(() => {
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    if (mode !== 'video') return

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
  }, [isPlaying, mode])

  useEffect(() => {
    if (!sleepTimerMinutes || !sleepTimerEndAt) return
    const remaining = sleepTimerEndAt - Date.now()

    if (remaining <= 0) {
      getActiveMedia()?.pause()
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
      return
    }

    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current)

    sleepTimerRef.current = setTimeout(() => {
      getActiveMedia()?.pause()
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
    }, remaining)

    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current)
    }
  }, [sleepTimerMinutes, sleepTimerEndAt, mode])

  useEffect(() => {
    if (cinematicIntervalRef.current) {
      clearInterval(cinematicIntervalRef.current)
      cinematicIntervalRef.current = null
    }

    if (!cinematicEnabled || mode !== 'video') return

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
  }, [cinematicEnabled, mode, streamUrl])

  useEffect(() => {
    const palette = cinematicPaletteRef.current

    onCinematicStateChange?.({
      enabled: cinematicEnabled && mode === 'video',
      mode: cinematicMode,
      ...palette,
      samplePoints: cinematicEnabled && mode === 'video' ? cinematicSamplePoints : [],
      sourceWidth: cinematicEnabled && mode === 'video' ? cinematicSourceSize.w : 0,
      sourceHeight: cinematicEnabled && mode === 'video' ? cinematicSourceSize.h : 0,
    })
  }, [cinematicEnabled, cinematicMode, mode, cinematicSamplePoints, cinematicSourceSize, onCinematicStateChange])

  const switchToAudio = async () => {
    const video = videoRef.current
    const audio = audioRef.current
    if (!video || !audio || switchingMode) return

    try {
      setSwitchingMode(true)
      const sourceTime = video.currentTime
      const wasPlaying = !video.paused
      video.pause()
      if (audio.readyState < 1) {
        audio.load()
        await waitForMetadata(audio)
      }
      audio.currentTime = sourceTime
      audio.playbackRate = playbackRate
      if (wasPlaying) await audio.play()
      setMode('audio')
      setForceVideoPosterOverlay(false)
      setAwaitingVideoPlayIntent(false)
      logThumb('switchToAudio', { videoSlug, sourceTime, wasPlaying })
      setSettingsOpen(false)
    } finally {
      setSwitchingMode(false)
    }
  }

  const switchToVideo = async () => {
    const video = videoRef.current
    const audio = audioRef.current
    if (!video || !audio || switchingMode) return

    try {
      setSwitchingMode(true)
      const sourceTime = audio.currentTime
      const wasPlaying = !audio.paused
      audio.pause()
      if (video.readyState < 1) {
        video.load()
        await waitForMetadata(video)
      }
      video.currentTime = sourceTime
      video.playbackRate = playbackRate
      if (wasPlaying) {
        setForceVideoPosterOverlay(false)
        setAwaitingVideoPlayIntent(false)
      } else {
        video.pause()
        setForceVideoPosterOverlay(true)
        setAwaitingVideoPlayIntent(true)
      }
      setMode('video')
      if (wasPlaying) await video.play()
      logThumb('switchToVideo', { videoSlug, sourceTime, wasPlayingAudio: wasPlaying, keepsPosterUntilVideoPlay: true })
    } finally {
      setSwitchingMode(false)
    }
  }

  const togglePlayPause = async () => {
    const active = getActiveMedia()
    if (!active) return
    if (active.paused || active.ended) {
      if (mode === 'video') {
        setForceVideoPosterOverlay(false)
        setAwaitingVideoPlayIntent(false)
        logThumb('video play intent detected; hide poster overlay', { videoSlug, time: active.currentTime })
      }
      await active.play()
    } else {
      active.pause()
      if (mode === 'video') logThumb('video paused', { videoSlug, time: active.currentTime })
    }
  }

  const handleSeekChange = (value: string) => {
    const active = getActiveMedia()
    if (!active) return
    if (mode === 'video') {
      setForceVideoPosterOverlay(false)
      setAwaitingVideoPlayIntent(false)
    }
    active.currentTime = Number.isFinite(Number(value)) ? Number(value) : 0
    setPlaybackTime(active.currentTime)
  }

  const skipBy = (seconds: number) => {
    const active = getActiveMedia()
    if (!active) return
    const max = Number.isFinite(active.duration) ? active.duration : active.currentTime + seconds
    active.currentTime = Math.max(0, Math.min(active.currentTime + seconds, max))
  }

  const handleVolumeChange = (value: string) => {
    const active = getActiveMedia()
    if (!active) return
    const nextVolume = Math.max(0, Math.min(1, Number(value)))
    active.volume = nextVolume
    active.muted = nextVolume === 0
    setVolume(nextVolume)
    setMuted(active.muted)
  }

  const toggleMute = () => {
    const active = getActiveMedia()
    if (!active) return
    active.muted = !active.muted
    setMuted(active.muted)
  }

  const toggleFullscreen = async () => {
    const container = containerRef.current
    if (!container) return
    if (!document.fullscreenElement) await container.requestFullscreen()
    else await document.exitFullscreen()
  }

  const togglePictureInPicture = async () => {
    const video = videoRef.current
    if (!video || !pipSupported || mode !== 'video') return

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
    if (mode !== 'video') return
    setShowControls(true)
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    if (isPlaying) hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 3000)
  }

  const handlePointerLeave = () => {
    if (mode !== 'video' || !isPlaying) return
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
      mode,
      isPlaying,
      awaitingVideoPlayIntent,
      forceVideoPosterOverlay,
      hasEffectivePoster: Boolean(effectivePoster),
      posterLoadFailed,
      hasGeneratedPoster: Boolean(generatedPoster),
    })
  }, [mode, isPlaying, awaitingVideoPlayIntent, forceVideoPosterOverlay, effectivePoster, posterLoadFailed, generatedPoster, videoSlug])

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
        className={`relative w-full overflow-hidden transition-[background,box-shadow] duration-300 ${isAudioMode ? 'min-h-[340px] rounded-2xl sm:rounded-3xl border border-white/10 bg-gradient-to-br from-zinc-950 via-neutral-900 to-zinc-800 shadow-2xl' : 'bg-transparent'}`}
        style={mode === 'video' && cinematicEnabled ? {
          background: '#000',
        } : undefined}
      >

        <div className={`absolute left-2 top-2 sm:left-3 sm:top-3 z-30 flex items-center gap-2 transition-opacity duration-300 ${mode === 'video' && !showControls ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <button onClick={switchToAudio} disabled={mode === 'audio' || switchingMode} className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border text-white transition ${mode === 'audio' ? 'border-red-400/50 bg-red-500/40' : 'border-white/30 bg-black/65 hover:bg-black/80'} disabled:opacity-50`}>
            <Headphones className="h-4 w-4" />
          </button>
          <button onClick={switchToVideo} disabled={mode === 'video' || switchingMode} className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border text-white transition ${mode === 'video' ? 'border-sky-400/50 bg-sky-500/40' : 'border-white/30 bg-black/65 hover:bg-black/80'} disabled:opacity-50`}>
            <MonitorPlay className="h-4 w-4" />
          </button>
        </div>

        <div className="w-full h-full bg-transparent relative cursor-default flex items-center justify-center" style={mode === 'video' ? (isFullscreen ? { display: 'block', height: '100%' } : { display: 'block', aspectRatio: activeVideoAspectRatio }) : { display: 'none' }} onMouseMove={handlePointerMove} onMouseLeave={handlePointerLeave} onTouchStart={handlePointerMove}>
          <div id="persistent-player-slot" className="h-full w-full" onClick={() => void (muted ? activateSound() : togglePlayPause())} aria-label="Reproductor de video" />
          {mode === 'video' && muted && (
            <button type="button" onClick={() => void activateSound()} className="absolute inset-0 z-10 flex items-center justify-center bg-black/20 text-center text-sm font-semibold text-white" aria-label="Presionar para activar sonido">
              <span className="rounded-full bg-black/60 px-4 py-2 shadow-lg">Presionar para activar sonido</span>
            </button>
          )}
          {mode === 'video' && effectivePoster && (forceVideoPosterOverlay || awaitingVideoPlayIntent) && (
            <div className="pointer-events-none absolute inset-0 z-[5]">
              <img src={effectivePoster} alt={`Miniatura de ${displayTitle}`} className="h-full w-full object-contain" />
            </div>
          )}

          {annotationVisible && (
            <button
              type="button"
              className={`absolute right-2 sm:right-4 z-30 h-10 w-10 sm:h-12 sm:w-12 overflow-hidden rounded-full border border-white/25 bg-black/70 shadow-xl backdrop-blur-md transition-all duration-300 ${showControls ? "bottom-14 sm:bottom-20" : "bottom-2 sm:bottom-4"}`}
              aria-label="Tarjeta del canal"
              title={displayArtist}
            >
              {channelAvatar ? (
                <img src={channelAvatar} alt={displayArtist} className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                  {displayArtist.slice(0, 1).toUpperCase()}
                </span>
              )}
            </button>
          )}

          <div className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-2.5 sm:p-3 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
            <div className="flex flex-col gap-2 text-white">
              <div
                className="relative w-full"
                onMouseMove={(event) => {
                  if (chapters.length === 0 || playbackDuration <= 0) {
                    setHoveredTimeline(null)
                    return
                  }
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const position = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width))
                  const time = position * playbackDuration
                  const chapter = getVideoChapterAtTime(chapters, time)
                  setHoveredTimeline(chapter ? { time, chapter } : null)
                }}
                onMouseLeave={() => setHoveredTimeline(null)}
              >
                <input
                  type="range"
                  min={0}
                  max={playbackDuration || 0}
                  step={0.1}
                  value={Math.min(playbackTime, playbackDuration || 0)}
                  onChange={(e) => handleSeekChange(e.target.value)}
                  aria-label="Posición de reproducción"
                  className="slider-progress relative z-0 w-full"
                  style={{ background: getTimelineBackground(playbackTime, playbackDuration, bufferedRanges, 'rgba(255,255,255,0.25)') }}
                />
                {chapters.length > 0 && playbackDuration > 0 && (
                  <>
                    <div className="pointer-events-none absolute inset-0 z-10">
                      {chapters.slice(1).map((chapter) => (
                        <span
                          key={`${chapter.startTime}-${chapter.title}`}
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-1 -translate-x-1/2 bg-[#181818] shadow-[0_0_1px_rgba(255,255,255,0.45)]"
                          style={{ left: `${(chapter.startTime / playbackDuration) * 100}%` }}
                        />
                      ))}
                    </div>
                    {hoveredTimeline && (
                      <div
                        className="pointer-events-none absolute bottom-full z-20 mb-2 max-w-[min(70vw,280px)] -translate-x-1/2 truncate rounded bg-black/90 px-2 py-1 text-xs text-white shadow-lg"
                        style={{ left: `${Math.min(90, Math.max(10, (hoveredTimeline.time / playbackDuration) * 100))}%` }}
                      >
                        {hoveredTimeline.chapter.title} · {formatClock(hoveredTimeline.time)}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm">
                <button onClick={togglePlayPause} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-red-600 hover:bg-red-500">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}</button>
                <button onClick={() => skipBy(-10)} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"><RotateCcw className="h-4 w-4" /></button>
                <button onClick={() => skipBy(10)} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"><RotateCw className="h-4 w-4" /></button>
                <span className="font-mono text-white/90 whitespace-nowrap">{formatClock(playbackTime)} / {formatClock(playbackDuration)}</span>
                {currentChapter && (
                  <span className="min-w-0 truncate text-[10px] text-white/80 sm:text-xs" title={currentChapter.title} aria-live="polite">
                    {currentChapter.title}
                  </span>
                )}

                <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                  {/* Autoplay Toggle - Solo visible cuando es último video de playlist o video normal sin playlist */}
                  {(!isPlaylist || isLastVideoInPlaylist) && (
                    <button
                      onClick={() => {
                        const newState = !localAutoplayEnabled
                        setLocalAutoplayEnabled(newState)
                        localStorage.setItem('yt_autoplay_enabled', String(newState))
                        onAutoplayToggle?.(newState)
                      }}
                      aria-label={localAutoplayEnabled ? "Desactivar reproducción automática" : "Activar reproducción automática"}
                      title={localAutoplayEnabled ? "Reproducción automática activada" : "Reproducción automática desactivada"}
                      className="relative h-5 w-9 rounded-full transition-colors duration-200 focus:outline-none bg-white/20 hover:bg-white/30"
                    >
                      {/* Track background */}
                      <span className={`absolute inset-0 rounded-full transition-colors duration-200 ${
                        localAutoplayEnabled ? 'bg-white/90' : 'bg-black/40'
                      }`} />
                      
                      {/* Thumb with icon */}
                      <span
                        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full shadow-md transition-all duration-200 flex items-center justify-center ${
                          localAutoplayEnabled 
                            ? 'translate-x-4 bg-black' 
                            : 'translate-x-0 bg-white'
                        }`}
                      >
                        {localAutoplayEnabled ? (
                          <Play className="h-2 w-2 text-white" fill="currentColor" />
                        ) : (
                          <Pause className="h-2 w-2 text-black" fill="currentColor" />
                        )}
                      </span>
                    </button>
                  )}
                  <button onClick={toggleMute} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">{muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
                  <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(e) => handleVolumeChange(e.target.value)} className="slider-volume hidden md:block w-24" style={{ background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${volume * 100}%, rgba(255,255,255,0.2) ${volume * 100}%, rgba(255,255,255,0.2) 100%)` }} />
                  <button onClick={() => onToggleTheaterMode?.()} aria-label={isTheaterMode ? "Desactivar modo cine" : "Activar modo cine"} title={isTheaterMode ? "Desactivar modo cine" : "Activar modo cine"} className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors ${isTheaterMode ? "bg-white text-black" : "bg-white/15 hover:bg-white/25"}`}><Clapperboard className="h-4 w-4" /></button>
                  <button onClick={() => { setSettingsView('main'); setSettingsOpen((p) => !p) }} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"><Settings className="h-4 w-4" /></button>
                  <button onClick={togglePictureInPicture} aria-label={isPictureInPicture ? "Salir de Picture-in-Picture" : "Activar Picture-in-Picture"} title={isPictureInPicture ? "Salir de Picture-in-Picture" : "Activar Picture-in-Picture"} disabled={!pipSupported || mode !== 'video'} className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isPictureInPicture ? 'bg-white text-black' : 'bg-white/15 hover:bg-white/25'}`}><PictureInPicture2 className="h-4 w-4" /></button>
                  <button onClick={toggleFullscreen} className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">{isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
                </div>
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

        <div className="px-4 pb-5 pt-20 sm:px-6 sm:pb-6" style={{ display: mode === 'audio' ? 'block' : 'none' }}>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 rounded-2xl border border-white/10 bg-black/35 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:gap-6 sm:p-6">
            <div className="relative mx-auto h-44 w-44 shrink-0 overflow-hidden rounded-2xl border border-white/15 shadow-2xl sm:mx-0 sm:h-52 sm:w-52">
              {effectivePoster ? (
                <img
                  src={effectivePoster}
                  alt={`Portada de ${displayTitle}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  onError={() => setPosterLoadFailed(true)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-700 to-zinc-900 text-zinc-300">
                  <svg className="h-16 w-16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 3a9 9 0 100 18 9 9 0 000-18zm1 5v7.2a2.8 2.8 0 11-1.6-2.54V9.7L17 8.3V6.7L13 8z" />
                  </svg>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15" />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-3 text-white">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.18em] text-red-300/90">Modo audio</p>
                <h3 className="line-clamp-2 text-2xl font-bold leading-tight sm:text-3xl">{displayTitle}</h3>
                <p className="truncate text-sm text-zinc-300 sm:text-base">{displayArtist}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-100/90">
                <span className="rounded-full bg-white/10 px-3 py-1">Single cover</span>
                <span className="rounded-full bg-emerald-500/25 px-3 py-1 text-emerald-200">Local</span>
                {videoInfo?.fileSizeFormatted && (
                  <span className="rounded-full bg-black/35 px-3 py-1">{videoInfo.fileSizeFormatted}</span>
                )}
                <span className="rounded-full bg-white/10 px-3 py-1">Aspecto {sourceAspectLabel}</span>
              </div>

              <audio
                ref={audioRef}
                preload="metadata"
                src={streamUrl}
                className="hidden"
              >
                Tu navegador no soporta el elemento de audio.
              </audio>

              <div className="mt-2 space-y-4">
                <div className="space-y-2">
                  <div className="group relative">
                    <input
                      type="range"
                      min={0}
                      max={playbackDuration || 0}
                      step={0.1}
                      value={Math.min(playbackTime, playbackDuration || 0)}
                      onChange={(e) => handleSeekChange(e.target.value)}
                      aria-label="Posición de reproducción"
                      className="slider-progress w-full"
                      style={{
                        background: getTimelineBackground(playbackTime, playbackDuration, bufferedRanges, 'rgba(255,255,255,0.2)')
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="font-mono tabular-nums">{formatClock(playbackTime)}</span>
                    <span className="font-mono tabular-nums">{formatClock(playbackDuration)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => skipBy(-10)}
                      aria-label="Retroceder 10 segundos"
                      title="Retroceder 10 segundos"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                      title={isPlaying ? 'Reproducir' : 'Pausar'}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-lg transition hover:scale-105 hover:bg-zinc-100"
                    >
                      {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current ml-0.5" />}
                    </button>
                    <button
                      onClick={() => skipBy(10)}
                      aria-label="Adelantar 10 segundos"
                      title="Adelantar 10 segundos"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <RotateCw className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={toggleMute}
                      aria-label={muted || volume === 0 ? 'Activar sonido' : 'Silenciar'}
                      title={muted || volume === 0 ? 'Activar sonido' : 'Silenciar'}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    <div className="group relative w-20">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={muted ? 0 : volume}
                        onChange={(e) => handleVolumeChange(e.target.value)}
                        className="slider-volume w-full"
                        style={{
                          background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${(volume * 100)}%, rgba(255,255,255,0.2) ${(volume * 100)}%, rgba(255,255,255,0.2) 100%)`
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>      </div>
    </>
  )
}