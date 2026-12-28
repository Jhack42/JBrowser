'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  TimerReset,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { usePersistentSeriePlayer } from './PersistentSeriePlayerProvider'
import { config } from '@/lib/config'

const sliderStyles = `
  .serie-slider{-webkit-appearance:none;appearance:none;height:4px;border-radius:2px;outline:none;cursor:pointer;transition:height .15s ease}
  .serie-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;opacity:0}
  .serie-slider::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:none;opacity:0}
  .serie-slider:hover{height:6px}
  .serie-slider:hover::-webkit-slider-thumb,.serie-slider:active::-webkit-slider-thumb,.serie-slider:hover::-moz-range-thumb,.serie-slider:active::-moz-range-thumb{opacity:1}
`

interface StreamUrlLocalPlayerProps {
  episodeId: number
  backendUrl?: string
  returnPath?: string
  initialTimeSeconds?: number
  onPlaybackReady?: () => void
  onCinematicStateChange?: (state: CinematicStatePayload) => void
}

interface VideoInfoLocal {
  success: boolean
  episodeId: number
  videoId: number
  seriesId: number
  seriesTitle: string
  seasonNumber: number
  episodeNumber: number
  episodeTitle: string
  description: string
  duration: number
  fileSize: number
  fileSizeFormatted: string
  streamUrl: string
  localPath: string
  supportsRangeRequests: boolean
  cacheEnabled: boolean
  storageType: string
  dashUrl: string
  hlsUrl: string
}

type SettingsView = 'main' | 'speed' | 'timer' | 'quality' | 'cinematic'
type CinematicMode = 'off' | 'segmentado' | 'anillo' | 'pegado'

export type CinematicStatePayload = {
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
  samplePoints: Array<{ id: string; side: Side; x: number; y: number; color: string }>
  sourceWidth: number
  sourceHeight: number
}

type CinematicPalette = Omit<CinematicStatePayload, 'enabled' | 'mode' | 'samplePoints' | 'sourceWidth' | 'sourceHeight'>
type Side = 'top' | 'right' | 'bottom' | 'left'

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
  return Array.from({ length: count }, (_, index) => start + index * step)
}

function buildPerimeterPoints(videoWidth: number, videoHeight: number) {
  const xs = getEvenPositions(videoWidth, SAMPLE_EDGE_INSET_PX, SAMPLE_POINT_DISTANCE_PX)
  const ys = getEvenPositions(videoHeight, SAMPLE_EDGE_INSET_PX, SAMPLE_POINT_DISTANCE_PX)
  const points: Array<{ side: Side; x: number; y: number }> = []
  xs.forEach((x) => points.push({ side: 'top', x, y: ys[0] }))
  for (let index = 1; index < ys.length - 1; index++) points.push({ side: 'right', x: xs[xs.length - 1], y: ys[index] })
  xs.slice().reverse().forEach((x) => points.push({ side: 'bottom', x, y: ys[ys.length - 1] }))
  for (let index = ys.length - 2; index > 0; index--) points.push({ side: 'left', x: xs[0], y: ys[index] })
  return points.map((point, index) => ({ id: `${point.side}-${index}`, ...point }))
}

function parseRgb(color: string) {
  const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!match) return { r: 40, g: 40, b: 40 }
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) }
}

function toRgb(red: number, green: number, blue: number) {
  return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`
}

function mixRgb(first: string, second: string, ratio = 0.5) {
  const firstColor = parseRgb(first)
  const secondColor = parseRgb(second)
  const weight = Math.max(0, Math.min(1, ratio))
  return toRgb(firstColor.r * (1 - weight) + secondColor.r * weight, firstColor.g * (1 - weight) + secondColor.g * weight, firstColor.b * (1 - weight) + secondColor.b * weight)
}

function formatClock(totalSeconds: number) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00'
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
}

export default function StreamUrlLocalSeriePlayer({ episodeId, backendUrl = config.apiUrl, returnPath = `/watch/serie/${episodeId}`, initialTimeSeconds = 0, onPlaybackReady, onCinematicStateChange }: StreamUrlLocalPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cinematicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cinematicPointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const cinematicSourceSizeRef = useRef({ w: 0, h: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [videoInfo, setVideoInfo] = useState<VideoInfoLocal | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [streamUrl, setStreamUrl] = useState('')
  const [isPictureInPicture, setIsPictureInPicture] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [playbackDuration, setPlaybackDuration] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsView, setSettingsView] = useState<SettingsView>('main')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null)
  const [sleepTimerEndAt, setSleepTimerEndAt] = useState<number | null>(null)
  const [sourceAspectRatio, setSourceAspectRatio] = useState('16 / 9')
  const [cinematicMode, setCinematicMode] = useState<CinematicMode>('anillo')
  const [cinematicSamplePoints, setCinematicSamplePoints] = useState<CinematicStatePayload['samplePoints']>([])
  const [cinematicSourceSize, setCinematicSourceSize] = useState({ w: 0, h: 0 })
  const [cinematicPalette, setCinematicPalette] = useState<CinematicPalette>({
    centerColor: 'rgb(40, 40, 40)', leftColor: 'rgb(40, 40, 40)', rightColor: 'rgb(40, 40, 40)',
    topColor: 'rgb(40, 40, 40)', bottomColor: 'rgb(40, 40, 40)', topLeftColor: 'rgb(40, 40, 40)',
    topRightColor: 'rgb(40, 40, 40)', bottomLeftColor: 'rgb(40, 40, 40)', bottomRightColor: 'rgb(40, 40, 40)',
  })
  const onPlaybackReadyRef = useRef(onPlaybackReady)
  onPlaybackReadyRef.current = onPlaybackReady
  const cinematicPaletteRef = useRef(cinematicPalette)
  const { register, report, videoRef } = usePersistentSeriePlayer()

  const cinematicEnabled = cinematicMode !== 'off'

  // Detectar cambios de fullscreen
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!(document.fullscreenElement || 
        (document as any).webkitFullscreenElement || 
        (document as any).mozFullScreenElement || 
        (document as any).msFullscreenElement)
      setIsFullscreen(isCurrentlyFullscreen)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    document.addEventListener('mozfullscreenchange', handleFullscreenChange)
    document.addEventListener('MSFullscreenChange', handleFullscreenChange)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange)
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange)
    }
  }, [])

  useEffect(() => {
    const setupVideo = async () => {
      try {
        setLoading(true)
        setError(null)
        
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('📺 [STREAMING LOCAL SERIE] Configurando episodio ID:', episodeId)
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        
        // Obtener información del episodio desde la API de streaming local
        const infoResponse = await fetch(`${backendUrl}/streaming-local/youtube/series/episode/${episodeId}/info`)
        
        if (!infoResponse.ok) {
          throw new Error(`Error ${infoResponse.status}: ${infoResponse.statusText}`)
        }

        const info: VideoInfoLocal = await infoResponse.json()
        
        if (!info.success) {
          throw new Error(info.description || 'Error al obtener información del episodio')
        }
        
        console.log('📦 Información del episodio local:')
        console.log('   ├─ Serie:', info.seriesTitle)
        console.log('   ├─ Temporada:', info.seasonNumber)
        console.log('   ├─ Episodio:', info.episodeNumber, '-', info.episodeTitle)
        console.log('   ├─ Tamaño:', info.fileSizeFormatted)
        console.log('   ├─ Ruta local:', info.localPath)
        console.log('   ├─ Tipo de almacenamiento:', info.storageType)
        console.log('   ├─ Range Requests:', info.supportsRangeRequests ? '✅ Soportado' : '❌ No soportado')
        console.log('   └─ Cache:', info.cacheEnabled ? '✅ Habilitado' : '❌ Deshabilitado')
        
        // URL de streaming local optimizada
        const streamUrl = `${backendUrl}/streaming-local/youtube/series/episode/${episodeId}`
        
        console.log('🔗 URL de streaming local:', streamUrl)
        
        // Configurar datos para la UI
        setVideoInfo(info)
        setStreamUrl(streamUrl)

        setLoading(false)
        
      } catch (err) {
        console.error('💥 Error al configurar streaming local:', err)
        setError(err instanceof Error ? err.message : 'Error desconocido')
        setLoading(false)
      }
    }

    setupVideo()
  }, [episodeId, backendUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl) return

    const sync = () => {
      setPlaybackTime(video.currentTime || 0)
      setPlaybackDuration(Number.isFinite(video.duration) ? video.duration : 0)
      setVolume(video.volume)
      setMuted(video.muted)
      setIsPlaying(!video.paused && !video.ended)
      report({
        currentTime: video.currentTime || 0,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        playing: !video.paused && !video.ended,
        muted: video.muted,
      })
    }
    const updateAspect = () => {
      if (!video.videoWidth || !video.videoHeight) return
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
      const divisor = gcd(video.videoWidth, video.videoHeight)
      setSourceAspectRatio(`${video.videoWidth / divisor} / ${video.videoHeight / divisor}`)
    }
    const handleError = () => setError(`Error al reproducir el video local. Código: ${video.error?.code || 'desconocido'}`)
    const events = ['timeupdate', 'durationchange', 'volumechange', 'play', 'pause', 'loadedmetadata'] as const
    events.forEach((eventName) => video.addEventListener(eventName, sync))
    video.addEventListener('loadedmetadata', updateAspect)
    video.addEventListener('error', handleError)
    video.addEventListener('enterpictureinpicture', () => setIsPictureInPicture(true))
    video.addEventListener('leavepictureinpicture', () => setIsPictureInPicture(false))
    sync()
    updateAspect()
    return () => {
      events.forEach((eventName) => video.removeEventListener(eventName, sync))
      video.removeEventListener('loadedmetadata', updateAspect)
      video.removeEventListener('error', handleError)
    }
  }, [streamUrl, report])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl || initialTimeSeconds <= 0) return

    const seekToInitialPosition = () => {
      if (Number.isFinite(video.duration) && initialTimeSeconds < video.duration) {
        video.currentTime = initialTimeSeconds
      }
      onPlaybackReadyRef.current?.()
    }
    const isCurrentEpisodeSource = video.currentSrc.includes(`/episode/${episodeId}`)
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA && isCurrentEpisodeSource) seekToInitialPosition()
    else video.addEventListener('loadedmetadata', seekToInitialPosition, { once: true })

    return () => video.removeEventListener('loadedmetadata', seekToInitialPosition)
  }, [episodeId, streamUrl, initialTimeSeconds, videoRef])

  useEffect(() => {
    if (!streamUrl || !videoInfo) return
    register({
      id: episodeId,
      href: returnPath,
      src: streamUrl,
      title: `${videoInfo.seriesTitle} · T${videoInfo.seasonNumber} E${videoInfo.episodeNumber}`,
      subtitle: videoInfo.episodeTitle,
    })
  }, [episodeId, returnPath, register, streamUrl, videoInfo])

  useEffect(() => {
    if (cinematicIntervalRef.current) clearInterval(cinematicIntervalRef.current)
    cinematicIntervalRef.current = null
    if (!cinematicEnabled) {
      setCinematicSamplePoints([])
      return
    }

    const video = videoRef.current
    if (!video) return
    const canvas = document.createElement('canvas')

    const sample = () => {
      try {
        if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
        const sourceWidth = video.videoWidth
        const sourceHeight = video.videoHeight
        if (cinematicSourceSizeRef.current.w !== sourceWidth || cinematicSourceSizeRef.current.h !== sourceHeight) {
          cinematicSourceSizeRef.current = { w: sourceWidth, h: sourceHeight }
          setCinematicSourceSize({ w: sourceWidth, h: sourceHeight })
          cinematicPointsRef.current = buildPerimeterPoints(sourceWidth, sourceHeight)
        }

        canvas.width = 128
        canvas.height = Math.max(24, Math.round((sourceHeight / sourceWidth) * canvas.width))
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) return
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        const scaleX = (canvas.width - 1) / Math.max(1, sourceWidth - 1)
        const scaleY = (canvas.height - 1) / Math.max(1, sourceHeight - 1)
        const radius = Math.max(1, Math.round((SAMPLE_WINDOW_PX / Math.max(1, sourceWidth)) * canvas.width))
        const points = cinematicPointsRef.current.map((point) => {
          const centerX = Math.max(0, Math.min(canvas.width - 1, Math.round(point.x * scaleX)))
          const centerY = Math.max(0, Math.min(canvas.height - 1, Math.round(point.y * scaleY)))
          const startX = Math.max(0, centerX - radius)
          const endX = Math.min(canvas.width - 1, centerX + radius)
          const startY = Math.max(0, centerY - radius)
          const endY = Math.min(canvas.height - 1, centerY + radius)
          let red = 0
          let green = 0
          let blue = 0
          let count = 0
          for (let y = startY; y <= endY; y++) {
            for (let x = startX; x <= endX; x++) {
              const offset = (y * canvas.width + x) * 4
              red += pixels[offset]
              green += pixels[offset + 1]
              blue += pixels[offset + 2]
              count++
            }
          }
          return { ...point, color: count ? toRgb(red / count, green / count, blue / count) : 'rgb(40, 40, 40)' }
        })
        setCinematicSamplePoints(points)

        const averageSide = (side: Side) => {
          const sidePoints = points.filter((point) => point.side === side)
          if (!sidePoints.length) return 'rgb(40, 40, 40)'
          const total = sidePoints.reduce((sum, point) => {
            const color = parseRgb(point.color)
            return { r: sum.r + color.r, g: sum.g + color.g, b: sum.b + color.b }
          }, { r: 0, g: 0, b: 0 })
          return toRgb(total.r / sidePoints.length, total.g / sidePoints.length, total.b / sidePoints.length)
        }
        const topColor = averageSide('top')
        const bottomColor = averageSide('bottom')
        const leftColor = averageSide('left')
        const rightColor = averageSide('right')
        const center = points.reduce((sum, point) => {
          const color = parseRgb(point.color)
          return { r: sum.r + color.r, g: sum.g + color.g, b: sum.b + color.b }
        }, { r: 0, g: 0, b: 0 })
        const centerColor = points.length ? toRgb(center.r / points.length, center.g / points.length, center.b / points.length) : 'rgb(40, 40, 40)'
        const nextPalette = {
          centerColor, leftColor, rightColor, topColor, bottomColor,
          topLeftColor: mixRgb(topColor, leftColor), topRightColor: mixRgb(topColor, rightColor),
          bottomLeftColor: mixRgb(bottomColor, leftColor), bottomRightColor: mixRgb(bottomColor, rightColor),
        }
        setCinematicPalette(nextPalette)
        cinematicPaletteRef.current = nextPalette
      } catch {
        // El navegador puede bloquear la lectura de píxeles por CORS.
      }
    }

    sample()
    cinematicIntervalRef.current = setInterval(sample, SAMPLE_INTERVAL_MS)
    return () => {
      if (cinematicIntervalRef.current) clearInterval(cinematicIntervalRef.current)
    }
  }, [cinematicEnabled, streamUrl])

  useEffect(() => {
    onCinematicStateChange?.({
      enabled: cinematicEnabled,
      mode: cinematicMode,
      ...cinematicPaletteRef.current,
      samplePoints: cinematicEnabled ? cinematicSamplePoints : [],
      sourceWidth: cinematicEnabled ? cinematicSourceSize.w : 0,
      sourceHeight: cinematicEnabled ? cinematicSourceSize.h : 0,
    })
  }, [cinematicEnabled, cinematicMode, cinematicSamplePoints, cinematicSourceSize, onCinematicStateChange])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    setPipSupported(Boolean('pictureInPictureEnabled' in document && document.pictureInPictureEnabled && !video.disablePictureInPicture))
    video.playbackRate = playbackRate
  }, [playbackRate, streamUrl])

  useEffect(() => {
    if (!sleepTimerMinutes || !sleepTimerEndAt) return
    const remaining = sleepTimerEndAt - Date.now()
    if (remaining <= 0) {
      videoRef.current?.pause()
      setSleepTimerMinutes(null)
      setSleepTimerEndAt(null)
      return
    }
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
    if (!isPlaying) {
      setShowControls(true)
      return
    }
    hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 3000)
    return () => {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    }
  }, [isPlaying])

  const togglePlayPause = async () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused || video.ended) await video.play()
    else video.pause()
  }

  const skipBy = (seconds: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = Math.max(0, Math.min(video.currentTime + seconds, video.duration || video.currentTime + seconds))
  }

  const handleSeekChange = (value: string) => {
    const video = videoRef.current
    if (video) video.currentTime = Number(value)
  }

  const handleVolumeChange = (value: string) => {
    const video = videoRef.current
    if (!video) return
    video.volume = Math.max(0, Math.min(1, Number(value)))
    video.muted = video.volume === 0
  }

  const toggleMute = () => {
    const video = videoRef.current
    if (video) video.muted = !video.muted
  }

  const toggleFullscreen = async () => {
    if (!containerRef.current) return
    if (document.fullscreenElement) await document.exitFullscreen()
    else await containerRef.current.requestFullscreen()
  }

  const togglePictureInPicture = async () => {
    const video = videoRef.current
    if (!video || !pipSupported) return
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture()
      else await video.requestPictureInPicture()
    } catch {
      setError('Picture-in-Picture no está disponible en este navegador.')
    }
  }

  const handlePointerMove = () => {
    setShowControls(true)
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    if (isPlaying) hideControlsTimerRef.current = setTimeout(() => setShowControls(false), 3000)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space' || event.key.toLowerCase() === 'k') {
        event.preventDefault()
        void togglePlayPause()
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        void toggleFullscreen()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        skipBy(-10)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        skipBy(10)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const configureSleepTimer = (minutes: number | null) => {
    setSleepTimerMinutes(minutes)
    setSleepTimerEndAt(minutes == null ? null : Date.now() + minutes * 60_000)
    setSettingsView('main')
  }

  const sleepTimerLabel = sleepTimerMinutes && sleepTimerEndAt
    ? `${Math.max(1, Math.ceil((sleepTimerEndAt - Date.now()) / 60_000))} min restantes`
    : 'Desactivado'

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-green-600"></div>
        <p className="text-gray-600">Configurando streaming desde servidor local...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
        <p className="font-semibold text-red-800 mb-1">Error al cargar el video local</p>
        <p className="text-red-600 text-sm">{error}</p>
        <p className="text-gray-500 text-xs mt-2">
          El video puede no estar almacenado en la carpeta local del servidor.
        </p>
      </div>
    )
  }

  const progress = playbackDuration > 0 ? (playbackTime / playbackDuration) * 100 : 0
  const displayTitle = videoInfo ? `${videoInfo.seriesTitle} · T${videoInfo.seasonNumber} E${videoInfo.episodeNumber}` : 'Episodio'

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: sliderStyles }} />
      <div ref={containerRef} className="relative w-full overflow-hidden bg-black" style={{ aspectRatio: sourceAspectRatio }} onMouseMove={handlePointerMove} onTouchStart={handlePointerMove}>
        <div id="persistent-player-slot" className="h-full w-full bg-black" onClick={() => void togglePlayPause()} aria-label="Reproductor de episodio" />

        <div className={`pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/75 to-transparent p-4 transition-opacity duration-300 sm:p-5 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-red-300">Servidor local</p>
          <h2 className="mt-1 max-w-[85%] truncate text-sm font-semibold text-white sm:text-base">{displayTitle}</h2>
          <p className="mt-0.5 max-w-[85%] truncate text-xs text-white/70">{videoInfo?.episodeTitle}</p>
        </div>

        <div className={`absolute inset-x-0 bottom-0 z-20 bg-transparent p-2.5 pt-12 text-white transition-opacity duration-300 sm:p-4 sm:pt-16 ${showControls ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
          <input aria-label="Progreso del episodio" type="range" min={0} max={playbackDuration || 0} step={0.1} value={Math.min(playbackTime, playbackDuration || 0)} onChange={(event) => handleSeekChange(event.target.value)} className="serie-slider w-full" style={{ background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${progress}%, rgba(255,255,255,.28) ${progress}%, rgba(255,255,255,.28) 100%)` }} />
          <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
            <button type="button" onClick={() => void togglePlayPause()} aria-label={isPlaying ? 'Pausar' : 'Reproducir'} title={isPlaying ? 'Pausar' : 'Reproducir'} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 transition hover:bg-red-500 sm:h-10 sm:w-10">{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}</button>
            <button type="button" onClick={() => skipBy(-10)} aria-label="Retroceder 10 segundos" title="Retroceder 10 segundos" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25"><RotateCcw className="h-4 w-4" /></button>
            <button type="button" onClick={() => skipBy(10)} aria-label="Avanzar 10 segundos" title="Avanzar 10 segundos" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25"><RotateCw className="h-4 w-4" /></button>
            <span className="whitespace-nowrap font-mono text-[11px] text-white/90 sm:text-sm">{formatClock(playbackTime)} / {formatClock(playbackDuration)}</span>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <button type="button" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Activar sonido' : 'Silenciar'} title={muted || volume === 0 ? 'Activar sonido' : 'Silenciar'} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25">{muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
              <input aria-label="Volumen" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => handleVolumeChange(event.target.value)} className="serie-slider hidden w-20 md:block" style={{ background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${volume * 100}%, rgba(255,255,255,.25) ${volume * 100}%, rgba(255,255,255,.25) 100%)` }} />
              <button type="button" onClick={() => { setSettingsView('main'); setSettingsOpen((open) => !open) }} aria-label="Ajustes" title="Ajustes" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25"><Settings className="h-4 w-4" /></button>
              <button type="button" onClick={() => void togglePictureInPicture()} disabled={!pipSupported} aria-label="Picture-in-Picture" title="Picture-in-Picture" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40"><PictureInPicture2 className={`h-4 w-4 ${isPictureInPicture ? 'text-red-300' : ''}`} /></button>
              <button type="button" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25">{isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
            </div>
          </div>
        </div>

        {settingsOpen && showControls && <div className="absolute bottom-16 right-2 z-40 max-h-[calc(100%-5rem)] w-[min(calc(100%-1rem),300px)] overflow-y-auto rounded-xl border border-white/10 bg-zinc-900/90 p-2 text-white shadow-2xl backdrop-blur-xl sm:bottom-20 sm:right-4">
          {settingsView !== 'main' && <button type="button" onClick={() => setSettingsView('main')} className="mb-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-white/10"><ChevronLeft className="h-4 w-4" />Volver</button>}
          {settingsView === 'main' && <div className="space-y-1">
            <button type="button" onClick={() => setSettingsView('cinematic')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><Sparkles className="h-4 w-4" /><span className="flex-1 text-sm">Iluminación cinematográfica</span><span className="text-xs text-zinc-400">{cinematicMode === 'off' ? 'Desactivada' : cinematicMode}</span><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
            <button type="button" onClick={() => setSettingsView('speed')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><Gauge className="h-4 w-4" /><span className="flex-1 text-sm">Velocidad</span><span className="text-xs text-zinc-400">{playbackRate}x</span><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
            <button type="button" onClick={() => setSettingsView('timer')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><Moon className="h-4 w-4" /><span className="flex-1 text-sm">Temporizador</span><span className="text-xs text-zinc-400">{sleepTimerLabel}</span><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
            <button type="button" onClick={() => setSettingsView('quality')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><Settings className="h-4 w-4" /><span className="flex-1 text-sm">Calidad</span><span className="text-xs text-zinc-400">Fuente local</span><ChevronRight className="h-4 w-4 text-zinc-400" /></button>
          </div>}
          {settingsView === 'speed' && [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => <button type="button" key={rate} onClick={() => { setPlaybackRate(rate); setSettingsView('main') }} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm hover:bg-white/10"><span className="flex-1">{rate}x</span>{rate === playbackRate && <Check className="h-4 w-4 text-emerald-300" />}</button>)}
          {settingsView === 'timer' && [null, 5, 10, 15, 30, 60].map((minutes) => <button type="button" key={minutes ?? 'off'} onClick={() => configureSleepTimer(minutes)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-white/10"><TimerReset className="h-4 w-4" /><span className="flex-1">{minutes == null ? 'Desactivado' : `${minutes} minutos`}</span>{minutes === sleepTimerMinutes && <Check className="h-4 w-4 text-emerald-300" />}</button>)}
          {settingsView === 'cinematic' && [
            { value: 'off', label: 'Desactivada', note: 'Sin iluminación exterior' },
            { value: 'segmentado', label: 'Segmentada', note: 'Bandas laterales' },
            { value: 'anillo', label: 'Anillo', note: 'Rodea todo el reproductor' },
            { value: 'pegado', label: 'Pegada', note: 'Pegada a los bordes del vídeo' },
          ].map((option) => <button type="button" key={option.value} onClick={() => { setCinematicMode(option.value as CinematicMode); setSettingsView('main') }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><span className="flex-1"><span className="block text-sm">{option.label}</span><span className="block text-[11px] text-zinc-400">{option.note}</span></span>{cinematicMode === option.value && <Check className="h-4 w-4 text-emerald-300" />}</button>)}
          {settingsView === 'quality' && <div className="px-3 py-2 text-sm"><p className="font-medium">Fuente local</p><p className="mt-1 text-xs text-zinc-400">Este episodio se entrega en la calidad original del archivo.</p>{videoInfo?.fileSizeFormatted && <p className="mt-3 text-xs text-zinc-500">{videoInfo.fileSizeFormatted} · {videoInfo.supportsRangeRequests ? 'Navegación rápida disponible' : 'Navegación limitada'}</p>}</div>}
        </div>}
      </div>
    </>
  )
}
