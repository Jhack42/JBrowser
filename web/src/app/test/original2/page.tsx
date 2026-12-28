'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

type Side = 'top' | 'right' | 'bottom' | 'left'

type SamplePoint = {
  id: string
  side: Side
  x: number
  y: number
  color: string
}

type FrameAnalysisEntry = {
  points: SamplePoint[]
  averageColor: string
  changeStrength: number
}

type VideoFrameMetadata = {
  mediaTime: number
  presentedFrames: number
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (_now: number, metadata: VideoFrameMetadata) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

type AmbientHalo = {
  id: string
  left: string
  top: string
  width: string
  height: string
  color: string
}

type AmbientMode = 'segmentado' | 'anillo' | 'pegado'

const FALLBACK_COLOR = 'rgb(40, 40, 40)'
const VIDEO_SRC = '/videos/video2.mp4'
const TARGET_WIDTH = 128
const LOOKAHEAD_COMPENSATION_SECONDS = 0.12
const PREFETCH_WINDOW_SECONDS = 6
const CACHE_BUCKET_MS = 50
const ANALYSIS_PLAYBACK_RATE = 1.35

// Ajusta este valor para subir/bajar la densidad de puntos en todos los lados.
const SAMPLE_POINT_DISTANCE_PX = 110
const SAMPLE_EDGE_INSET_PX = 20
const SAMPLE_WINDOW_PX = 18

const toRgb = (r: number, g: number, b: number) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`

function rgbToRgba(color: string, alpha: number) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!m) return `rgba(24,24,24,${alpha})`
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`
}

function parseRgb(color: string) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!m) return { r: 40, g: 40, b: 40 }
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) }
}

function mixRgb(a: string, b: string, ratio = 0.5) {
  const ca = parseRgb(a)
  const cb = parseRgb(b)
  const w = Math.max(0, Math.min(1, ratio))
  return toRgb(ca.r * (1 - w) + cb.r * w, ca.g * (1 - w) + cb.g * w, ca.b * (1 - w) + cb.b * w)
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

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

function getBucketTime(seconds: number) {
  return Math.max(0, Math.round((seconds * 1000) / CACHE_BUCKET_MS) * CACHE_BUCKET_MS)
}

function cloneSamplePoints(points: SamplePoint[]) {
  return points.map((point) => ({ ...point }))
}

function getAverageColor(points: SamplePoint[]) {
  if (points.length === 0) return FALLBACK_COLOR

  let r = 0
  let g = 0
  let b = 0

  for (const point of points) {
    const color = parseRgb(point.color)
    r += color.r
    g += color.g
    b += color.b
  }

  return toRgb(r / points.length, g / points.length, b / points.length)
}

function getColorDistance(a: string, b: string) {
  const ca = parseRgb(a)
  const cb = parseRgb(b)
  const dr = ca.r - cb.r
  const dg = ca.g - cb.g
  const db = ca.b - cb.b
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

function buildFrameAnalysisEntry(points: SamplePoint[], previousEntry?: FrameAnalysisEntry): FrameAnalysisEntry {
  const averageColor = getAverageColor(points)
  const previousAverage = previousEntry?.averageColor ?? averageColor
  const averageDistance = getColorDistance(averageColor, previousAverage)

  let pointDistanceSum = 0
  if (previousEntry && previousEntry.points.length === points.length) {
    for (let i = 0; i < points.length; i++) {
      pointDistanceSum += getColorDistance(points[i].color, previousEntry.points[i].color)
    }
  }

  const pointDistance = points.length > 0 ? pointDistanceSum / points.length : 0
  const changeStrength = Math.min(1, Math.max(averageDistance / 170, pointDistance / 140))

  return {
    points,
    averageColor,
    changeStrength,
  }
}

function ensurePerimeterPoints(
  sourceW: number,
  sourceH: number,
  pointsRef: React.MutableRefObject<Array<{ id: string; side: Side; x: number; y: number }>>,
  sourceSizeRef: React.MutableRefObject<{ w: number; h: number }>,
) {
  if (sourceSizeRef.current.w !== sourceW || sourceSizeRef.current.h !== sourceH || pointsRef.current.length === 0) {
    sourceSizeRef.current = { w: sourceW, h: sourceH }
    pointsRef.current = buildPerimeterPoints(sourceW, sourceH)
  }
}

function sampleVideoFrameColors(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  pointsRef: React.MutableRefObject<Array<{ id: string; side: Side; x: number; y: number }>>,
  sourceSizeRef: React.MutableRefObject<{ w: number; h: number }>,
) {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return null

  const sourceW = video.videoWidth
  const sourceH = video.videoHeight
  ensurePerimeterPoints(sourceW, sourceH, pointsRef, sourceSizeRef)

  canvas.width = TARGET_WIDTH
  canvas.height = Math.max(24, Math.round((sourceH / sourceW) * TARGET_WIDTH))

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const scaleX = (canvas.width - 1) / Math.max(1, sourceW - 1)
  const scaleY = (canvas.height - 1) / Math.max(1, sourceH - 1)
  const radius = Math.max(1, Math.round((SAMPLE_WINDOW_PX / Math.max(1, sourceW)) * canvas.width))

  return pointsRef.current.map((point) => {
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
        c += 1
      }
    }

    return {
      ...point,
      color: toRgb(c > 0 ? r / c : 40, c > 0 ? g / c : 40, c > 0 ? b / c : 40),
    }
  })
}

export default function TestPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const analysisVideoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const analysisCanvasRef = useRef<HTMLCanvasElement>(null)
  const frameRequestRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastSampledMediaTimeRef = useRef(-1)
  const pointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const sourceSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const colorCacheRef = useRef(new Map<number, FrameAnalysisEntry>())
  const prefetchingRef = useRef(false)
  const requestedPrefetchUntilRef = useRef(0)
  const analysisGenerationRef = useRef(0)
  const analysisFrameRequestRef = useRef<number | null>(null)
  const analysisRafRef = useRef<number | null>(null)
  const analysisLastMediaTimeRef = useRef(-1)
  const latestAnalysisTimeRef = useRef(0)
  const lastAnalysisEntryRef = useRef<FrameAnalysisEntry | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('anillo')
  const [samplePoints, setSamplePoints] = useState<SamplePoint[]>([])
  const [analysisProgressTime, setAnalysisProgressTime] = useState(0)

  const ambientBackground = useMemo(() => {
    if (!cinematicEnabled) return undefined
    return 'linear-gradient(to bottom, rgba(9,9,9,0.96), rgba(9,9,9,1))'
  }, [cinematicEnabled])

  const ambientHalos = useMemo<AmbientHalo[]>(() => {
    if (!cinematicEnabled || samplePoints.length === 0) return []

    const w = Math.max(1, sourceSizeRef.current.w)
    const h = Math.max(1, sourceSizeRef.current.h)

    return samplePoints.map((point) => {
      const px = (point.x / w) * 100
      const py = (point.y / h) * 100

      let ax = px
      let ay = py
      let haloW = '32%'
      let haloH = '28%'

      if (point.side === 'top') {
        ay = py - 16
        haloW = '30%'
        haloH = '24%'
      } else if (point.side === 'bottom') {
        ay = py + 16
        haloW = '30%'
        haloH = '24%'
      } else if (point.side === 'left') {
        ax = px - 20
        haloW = '34%'
        haloH = '42%'
      } else {
        ax = px + 20
        haloW = '34%'
        haloH = '42%'
      }

      return {
        id: point.id,
        left: `${ax}%`,
        top: `${ay}%`,
        width: haloW,
        height: haloH,
        color: point.color,
      }
    })
  }, [cinematicEnabled, samplePoints])
  const ringAmbient = useMemo(() => {
    if (!cinematicEnabled || samplePoints.length === 0) {
      return {
        top: FALLBACK_COLOR,
        right: FALLBACK_COLOR,
        bottom: FALLBACK_COLOR,
        left: FALLBACK_COLOR,
        topLeft: FALLBACK_COLOR,
        topRight: FALLBACK_COLOR,
        bottomLeft: FALLBACK_COLOR,
        bottomRight: FALLBACK_COLOR,
      }
    }

    const avgSide = (side: Side) => {
      const sidePoints = samplePoints.filter((p) => p.side === side)
      if (sidePoints.length === 0) return FALLBACK_COLOR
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

    const top = avgSide('top')
    const right = avgSide('right')
    const bottom = avgSide('bottom')
    const left = avgSide('left')

    return {
      top,
      right,
      bottom,
      left,
      topLeft: mixRgb(top, left, 0.5),
      topRight: mixRgb(top, right, 0.5),
      bottomLeft: mixRgb(bottom, left, 0.5),
      bottomRight: mixRgb(bottom, right, 0.5),
    }
  }, [cinematicEnabled, samplePoints])

  useEffect(() => {
    colorCacheRef.current.clear()
    requestedPrefetchUntilRef.current = 0
    prefetchingRef.current = false
    analysisGenerationRef.current += 1
    analysisLastMediaTimeRef.current = -1
    latestAnalysisTimeRef.current = 0
    lastAnalysisEntryRef.current = null
    setAnalysisProgressTime(0)
  }, [])

  useEffect(() => {
    const analysisVideo = analysisVideoRef.current
    const analysisCanvas = analysisCanvasRef.current
    if (!analysisVideo || !analysisCanvas) return

    const ctx = analysisCanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    let disposed = false
    let progressFrame = 0

    const updateAnalysisProgress = (time: number) => {
      latestAnalysisTimeRef.current = time
      if (progressFrame) return
      progressFrame = requestAnimationFrame(() => {
        progressFrame = 0
        setAnalysisProgressTime(latestAnalysisTimeRef.current)
      })
    }

    const clearAnalysisScheduling = () => {
      const analysis = analysisVideo as VideoWithFrameCallback
      if (analysis.cancelVideoFrameCallback && analysisFrameRequestRef.current !== null) {
        analysis.cancelVideoFrameCallback(analysisFrameRequestRef.current)
        analysisFrameRequestRef.current = null
      }
      if (analysisRafRef.current !== null) {
        cancelAnimationFrame(analysisRafRef.current)
        analysisRafRef.current = null
      }
    }

    const trimCache = (centerTime: number) => {
      const minBucket = getBucketTime(Math.max(0, centerTime - 3))
      const maxBucket = getBucketTime(centerTime + PREFETCH_WINDOW_SECONDS + 3)
      for (const bucket of colorCacheRef.current.keys()) {
        if (bucket < minBucket || bucket > maxBucket) {
          colorCacheRef.current.delete(bucket)
        }
      }
    }

    const captureCurrentAnalysisFrame = (mediaTime = analysisVideo.currentTime) => {
      if (disposed || document.hidden) return
      if (Math.abs(mediaTime - analysisLastMediaTimeRef.current) < 0.001) return
      analysisLastMediaTimeRef.current = mediaTime

      const sampled = sampleVideoFrameColors(analysisVideo, analysisCanvas, ctx, pointsRef, sourceSizeRef)
      if (!sampled) return

      const analysisEntry = buildFrameAnalysisEntry(sampled, lastAnalysisEntryRef.current ?? undefined)
      lastAnalysisEntryRef.current = analysisEntry
      colorCacheRef.current.set(getBucketTime(mediaTime), analysisEntry)
      trimCache(mediaTime)
      updateAnalysisProgress(mediaTime)
    }

    const keepAnalyzerAhead = async () => {
      if (disposed || analysisVideo.readyState < 1 || prefetchingRef.current) return
      const mainVideo = videoRef.current
      if (!mainVideo) return

      const targetAheadTime = Math.min(
        Math.max(0, mainVideo.currentTime + LOOKAHEAD_COMPENSATION_SECONDS + PREFETCH_WINDOW_SECONDS),
        analysisVideo.duration || mainVideo.currentTime + LOOKAHEAD_COMPENSATION_SECONDS + PREFETCH_WINDOW_SECONDS,
      )

      const currentGap = analysisVideo.currentTime - mainVideo.currentTime
      if (currentGap < 0 || analysisVideo.currentTime + 0.05 < mainVideo.currentTime) {
        prefetchingRef.current = true
        clearAnalysisScheduling()
        analysisLastMediaTimeRef.current = -1
        analysisVideo.pause()
        analysisVideo.currentTime = Math.max(0, mainVideo.currentTime)
        prefetchingRef.current = false
        return
      }

      if (latestAnalysisTimeRef.current >= targetAheadTime - 0.05) {
        analysisVideo.pause()
        return
      }

      analysisVideo.playbackRate = ANALYSIS_PLAYBACK_RATE
      if (analysisVideo.paused) {
        try {
          await analysisVideo.play()
        } catch {
          return
        }
      }
    }

    const requestPrefetch = (currentTime: number) => {
      requestedPrefetchUntilRef.current = Math.max(requestedPrefetchUntilRef.current, currentTime + LOOKAHEAD_COMPENSATION_SECONDS + PREFETCH_WINDOW_SECONDS)
      void keepAnalyzerAhead()
    }

    const scheduleAnalysisFrames = () => {
      clearAnalysisScheduling()
      if (disposed || analysisVideo.paused || analysisVideo.ended || document.hidden) return

      const analysis = analysisVideo as VideoWithFrameCallback
      if (analysis.requestVideoFrameCallback) {
        analysisFrameRequestRef.current = analysis.requestVideoFrameCallback((_now, metadata) => {
          analysisFrameRequestRef.current = null
          captureCurrentAnalysisFrame(metadata.mediaTime)
          void keepAnalyzerAhead()
          scheduleAnalysisFrames()
        })
        return
      }

      const tick = () => {
        analysisRafRef.current = null
        if (disposed || analysisVideo.paused || analysisVideo.ended || document.hidden) return
        captureCurrentAnalysisFrame(analysisVideo.currentTime)
        void keepAnalyzerAhead()
        analysisRafRef.current = requestAnimationFrame(tick)
      }

      analysisRafRef.current = requestAnimationFrame(tick)
    }

    const handleReady = () => {
      analysisVideo.muted = true
      analysisVideo.preload = 'auto'
      requestPrefetch(0)
    }
    const handlePlay = () => scheduleAnalysisFrames()
    const handlePause = () => clearAnalysisScheduling()
    const handleSeeked = () => {
      captureCurrentAnalysisFrame(analysisVideo.currentTime)
      void keepAnalyzerAhead()
      if (!analysisVideo.paused) scheduleAnalysisFrames()
    }

    analysisVideo.addEventListener('loadedmetadata', handleReady)
    analysisVideo.addEventListener('play', handlePlay)
    analysisVideo.addEventListener('pause', handlePause)
    analysisVideo.addEventListener('seeked', handleSeeked)
    if (analysisVideo.readyState >= 1) handleReady()

    ;(window as Window & { __original2RequestPrefetch?: (time: number) => void }).__original2RequestPrefetch = requestPrefetch

    return () => {
      disposed = true
      analysisVideo.pause()
      clearAnalysisScheduling()
      if (progressFrame) cancelAnimationFrame(progressFrame)
      analysisGenerationRef.current += 1
      delete (window as Window & { __original2RequestPrefetch?: (time: number) => void }).__original2RequestPrefetch
      analysisVideo.removeEventListener('loadedmetadata', handleReady)
      analysisVideo.removeEventListener('play', handlePlay)
      analysisVideo.removeEventListener('pause', handlePause)
      analysisVideo.removeEventListener('seeked', handleSeeked)
    }
  }, [])

  useEffect(() => {
    const clearScheduledWork = () => {
      const video = videoRef.current as VideoWithFrameCallback | null
      if (video?.cancelVideoFrameCallback && frameRequestRef.current !== null) {
        video.cancelVideoFrameCallback(frameRequestRef.current)
        frameRequestRef.current = null
      }

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }

    clearScheduledWork()
    if (!cinematicEnabled) return

    const video = videoRef.current as VideoWithFrameCallback | null
    const canvas = canvasRef.current
    if (!video || !canvas) return

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    let cancelled = false

    const requestPrefetch = (time: number) => {
      ;(window as Window & { __original2RequestPrefetch?: (time: number) => void }).__original2RequestPrefetch?.(time)
    }

    const sample = (mediaTime = video.currentTime) => {
      try {
        if (cancelled || document.hidden) return
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return
        if (Math.abs(mediaTime - lastSampledMediaTimeRef.current) < 0.001) return

        lastSampledMediaTimeRef.current = mediaTime
        const compensatedTime = Math.min(Math.max(0, mediaTime + LOOKAHEAD_COMPENSATION_SECONDS), video.duration || mediaTime + LOOKAHEAD_COMPENSATION_SECONDS)
        requestPrefetch(mediaTime)

        const cachedEntry = colorCacheRef.current.get(getBucketTime(compensatedTime))
        if (cachedEntry) {
          setSamplePoints(cloneSamplePoints(cachedEntry.points))
          return
        }

        const livePoints = sampleVideoFrameColors(video, canvas, ctx, pointsRef, sourceSizeRef)
        if (livePoints) {
          const previousEntry = colorCacheRef.current.get(getBucketTime(mediaTime - CACHE_BUCKET_MS / 1000))
          const liveEntry = buildFrameAnalysisEntry(livePoints, previousEntry)
          colorCacheRef.current.set(getBucketTime(mediaTime), liveEntry)
          setSamplePoints(cloneSamplePoints(liveEntry.points))
        }
      } catch (err) {
        console.error('Error sampling video colors:', err)
      }
    }

    const scheduleWithVideoFrames = () => {
      clearScheduledWork()
      if (cancelled || video.paused || video.ended || document.hidden) return

      if (video.requestVideoFrameCallback) {
        frameRequestRef.current = video.requestVideoFrameCallback((_now, metadata) => {
          frameRequestRef.current = null
          sample(metadata.mediaTime)
          scheduleWithVideoFrames()
        })
        return
      }

      const tick = () => {
        rafRef.current = null
        if (cancelled || video.paused || video.ended || document.hidden) return
        sample(video.currentTime)
        rafRef.current = requestAnimationFrame(tick)
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    const handlePlay = () => {
      lastSampledMediaTimeRef.current = -1
      sample(video.currentTime)
      scheduleWithVideoFrames()
    }

    const handlePause = () => clearScheduledWork()

    const handleSeeked = () => {
      lastSampledMediaTimeRef.current = -1
      sample(video.currentTime)
    }

    lastSampledMediaTimeRef.current = -1
    sample(video.currentTime)
    if (!video.paused && !video.ended) scheduleWithVideoFrames()
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('seeked', handleSeeked)

    return () => {
      cancelled = true
      clearScheduledWork()
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('seeked', handleSeeked)
    }
  }, [cinematicEnabled])

  const togglePlayPause = async () => {
    const video = videoRef.current
    if (!video) return

    if (video.paused || video.ended) {
      await video.play()
      setIsPlaying(true)
    } else {
      video.pause()
      setIsPlaying(false)
    }
  }

  const handleSeek = (nextTime: number) => {
    const video = videoRef.current
    if (!video) return
    const boundedTime = Math.max(0, Math.min(nextTime, duration || 0))
    video.currentTime = boundedTime
    setCurrentTime(boundedTime)
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">Test de Iluminacion Cinematografica</h1>

        <div
          className="relative overflow-visible w-full transition-all duration-300"
          style={cinematicEnabled ? { background: ambientBackground } : undefined}
        >
          {cinematicEnabled && (
            <div className="pointer-events-none absolute inset-[-8%] z-0 overflow-visible">
              {ambientMode === 'segmentado' ? (
                <>
                  <div
                    className="absolute left-[-10%] top-[8%] h-[84%] w-[34%] blur-[96px] opacity-85 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(ringAmbient.left, 0.76)} 0%, ${rgbToRgba(ringAmbient.left, 0.26)} 42%, transparent 76%)` }}
                  />
                  <div
                    className="absolute right-[-10%] top-[8%] h-[84%] w-[34%] blur-[96px] opacity-85 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(ringAmbient.right, 0.76)} 0%, ${rgbToRgba(ringAmbient.right, 0.26)} 42%, transparent 76%)` }}
                  />
                </>
              ) : ambientMode === 'anillo' ? (
                <>
                  <div
                    className="absolute left-[6%] top-[-10%] h-[30%] w-[88%] blur-[92px] opacity-85 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.topLeft, 0.54)} 0%, ${rgbToRgba(ringAmbient.top, 0.7)} 50%, ${rgbToRgba(ringAmbient.topRight, 0.54)} 100%)` }}
                  />
                  <div
                    className="absolute left-[6%] bottom-[-10%] h-[30%] w-[88%] blur-[92px] opacity-82 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.bottom, 0.66)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }}
                  />
                  <div
                    className="absolute left-[-10%] top-[6%] h-[88%] w-[34%] blur-[96px] opacity-88 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.left, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 100%)` }}
                  />
                  <div
                    className="absolute right-[-10%] top-[6%] h-[88%] w-[34%] blur-[96px] opacity-88 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topRight, 0.52)} 0%, ${rgbToRgba(ringAmbient.right, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }}
                  />
                  <div
                    className="absolute left-[-8%] top-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-86 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.topLeft, 0.74)} 0%, transparent 72%)` }}
                  />
                  <div
                    className="absolute right-[-8%] top-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-86 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.topRight, 0.74)} 0%, transparent 72%)` }}
                  />
                  <div
                    className="absolute left-[-8%] bottom-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-84 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.bottomLeft, 0.72)} 0%, transparent 72%)` }}
                  />
                  <div
                    className="absolute right-[-8%] bottom-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-84 mix-blend-screen transition-[background] duration-200"
                    style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.bottomRight, 0.72)} 0%, transparent 72%)` }}
                  />
                </>
              ) : null}

              {ambientMode !== 'pegado' && ambientHalos.map((halo) => (
                <div
                  key={halo.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-[68px] opacity-80 mix-blend-screen transition-[left,top,background] duration-200"
                  style={{
                    left: halo.left,
                    top: halo.top,
                    width: halo.width,
                    height: halo.height,
                    background: `radial-gradient(circle, ${rgbToRgba(halo.color, 0.72)} 0%, ${rgbToRgba(halo.color, 0.28)} 42%, transparent 78%)`,
                  }}
                />
              ))}
            </div>
          )}

          {cinematicEnabled && ambientMode === 'pegado' && (
            <div className="pointer-events-none absolute inset-0 z-0 overflow-visible">
              {samplePoints.map((point) => {
                const w = Math.max(1, sourceSizeRef.current.w)
                const h = Math.max(1, sourceSizeRef.current.h)
                const px = (point.x / w) * 100
                const py = (point.y / h) * 100

                let left: string
                let top: string
                let haloW: string
                let haloH: string

                if (point.side === 'top') {
                  left = `${px}%`
                  top = '0%'
                  haloW = '18%'
                  haloH = '50%'
                } else if (point.side === 'bottom') {
                  left = `${px}%`
                  top = '100%'
                  haloW = '18%'
                  haloH = '50%'
                } else if (point.side === 'left') {
                  left = '0%'
                  top = `${py}%`
                  haloW = '24%'
                  haloH = '32%'
                } else {
                  left = '100%'
                  top = `${py}%`
                  haloW = '24%'
                  haloH = '32%'
                }

                return (
                  <div
                    key={point.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-[60px] opacity-90 mix-blend-screen transition-[left,top,background] duration-200"
                    style={{
                      left,
                      top,
                      width: haloW,
                      height: haloH,
                      background: `radial-gradient(circle, ${rgbToRgba(point.color, 0.82)} 0%, ${rgbToRgba(point.color, 0.30)} 40%, transparent 72%)`,
                    }}
                  />
                )
              })}
            </div>
          )}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video
              ref={videoRef}
              src={VIDEO_SRC}
              className="w-full h-auto"
              controls={false}
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onClick={togglePlayPause}
            />

            {cinematicEnabled && (
              <div className="pointer-events-none absolute inset-0">
                {samplePoints.map((point) => (
                  <div
                    key={point.id}
                    className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-white/60 shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
                    style={{
                      left: `${(point.x / Math.max(1, sourceSizeRef.current.w)) * 100}%`,
                      top: `${(point.y / Math.max(1, sourceSizeRef.current.h)) * 100}%`,
                      background: point.color,
                    }}
                  />
                ))}
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />
            <video ref={analysisVideoRef} src={VIDEO_SRC} className="hidden" muted preload="auto" playsInline tabIndex={-1} aria-hidden="true" />
            <canvas ref={analysisCanvasRef} className="hidden" />
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 items-center">
          <div className="w-full max-w-3xl rounded-xl border border-white/10 bg-black/35 px-4 py-3">
            <div className="relative">
              <div
                className="pointer-events-none absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-emerald-400/35"
                style={{
                  width: `${duration > 0 ? (Math.min(analysisProgressTime, duration) / duration) * 100 : 0}%`,
                }}
              />
              <input
                type="range"
                min={0}
                max={Math.max(duration, 0)}
                step={0.1}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="relative z-10 w-full accent-red-500"
                aria-label="Linea de tiempo del video"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-zinc-300">
              <span>{formatTime(currentTime)}</span>
              <span className="text-emerald-300">Analizado: {formatTime(analysisProgressTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <button
            onClick={togglePlayPause}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-full transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="h-5 w-5" />
                Pausar
              </>
            ) : (
              <>
                <Play className="h-5 w-5 ml-0.5" />
                Reproducir
              </>
            )}
          </button>

          <button
            onClick={() => setCinematicEnabled(!cinematicEnabled)}
            className={`flex items-center gap-2 px-6 py-3 rounded-full transition-colors ${
              cinematicEnabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            }`}
          >
            <Sparkles className="h-5 w-5" />
            Iluminacion Cinematografica: {cinematicEnabled ? 'Activada' : 'Desactivada'}
          </button>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/35 p-1 flex-wrap justify-center">
            <button
              onClick={() => setAmbientMode('segmentado')}
              className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'segmentado' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}
            >
              Segmentado
            </button>
            <button
              onClick={() => setAmbientMode('anillo')}
              className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'anillo' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}
            >
              Anillo
            </button>
            <button
              onClick={() => setAmbientMode('pegado')}
              className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'pegado' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}
            >
              Pegado
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}






