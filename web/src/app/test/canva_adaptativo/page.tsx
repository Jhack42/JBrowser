'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

type Side = 'top' | 'right' | 'bottom' | 'left'
type AmbientMode = 'segmentado' | 'anillo' | 'pegado'

type SamplePoint = {
  id: string
  side: Side
  x: number
  y: number
  color: string
}

type VideoFrameMetadata = {
  mediaTime: number
  presentedFrames: number
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (_now: number, metadata: VideoFrameMetadata) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

const FALLBACK_COLOR = 'rgb(40, 40, 40)'
const SAMPLE_EDGE_INSET_PX = 20
const SAMPLE_WINDOW_PX = 16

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

function getAdaptivePointCount() {
  if (typeof window === 'undefined') return 20
  const nav = navigator as Navigator & { deviceMemory?: number }
  const lowPower = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900 || (navigator.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4
  return lowPower ? 14 : 24
}

function buildPerimeterPoints(videoWidth: number, videoHeight: number, pointCount: number) {
  const count = Math.max(8, pointCount)
  const inset = SAMPLE_EDGE_INSET_PX
  const perimeter = (videoWidth + videoHeight) * 2 - inset * 8
  const step = Math.max(12, perimeter / count)
  const points: Array<{ side: Side; x: number; y: number }> = []

  for (let i = 0; i < count; i++) {
    const distance = i * step
    const topLen = videoWidth - inset * 2
    const rightLen = videoHeight - inset * 2
    const bottomLen = topLen
    const leftLen = rightLen
    const loop = topLen + rightLen + bottomLen + leftLen
    const d = ((distance % loop) + loop) % loop

    if (d < topLen) {
      points.push({ side: 'top', x: inset + d, y: inset })
    } else if (d < topLen + rightLen) {
      points.push({ side: 'right', x: videoWidth - inset, y: inset + (d - topLen) })
    } else if (d < topLen + rightLen + bottomLen) {
      points.push({ side: 'bottom', x: videoWidth - inset - (d - topLen - rightLen), y: videoHeight - inset })
    } else {
      points.push({ side: 'left', x: inset, y: videoHeight - inset - (d - topLen - rightLen - bottomLen) })
    }
  }

  return points.map((point, index) => ({ id: `${point.side}-${index}`, ...point }))
}

export default function CanvaAdaptativoPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRequestRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastSampledMediaTimeRef = useRef(-1)
  const sourceSizeRef = useRef({ w: 0, h: 0 })
  const pointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])

  const [isPlaying, setIsPlaying] = useState(false)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('anillo')
  const [pointCountInput, setPointCountInput] = useState('20')
  const [pointCount, setPointCount] = useState(20)
  const [samplePoints, setSamplePoints] = useState<SamplePoint[]>([])

  useEffect(() => {
    const adaptive = getAdaptivePointCount()
    setPointCount(adaptive)
    setPointCountInput(String(adaptive))
  }, [])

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
      const sidePoints = samplePoints.filter((point) => point.side === side)
      if (sidePoints.length === 0) return FALLBACK_COLOR
      let r = 0
      let g = 0
      let b = 0
      sidePoints.forEach((point) => {
        const color = parseRgb(point.color)
        r += color.r
        g += color.g
        b += color.b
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
      topLeft: mixRgb(top, left),
      topRight: mixRgb(top, right),
      bottomLeft: mixRgb(bottom, left),
      bottomRight: mixRgb(bottom, right),
    }
  }, [cinematicEnabled, samplePoints])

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
    const targetWidth = Math.max(72, Math.min(156, pointCount * 5))

    const sample = (mediaTime = video.currentTime) => {
      if (cancelled || document.hidden) return
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return
      if (Math.abs(mediaTime - lastSampledMediaTimeRef.current) < 0.001) return

      lastSampledMediaTimeRef.current = mediaTime

      const sourceW = video.videoWidth
      const sourceH = video.videoHeight
      if (sourceSizeRef.current.w !== sourceW || sourceSizeRef.current.h !== sourceH || pointsRef.current.length !== pointCount) {
        sourceSizeRef.current = { w: sourceW, h: sourceH }
        pointsRef.current = buildPerimeterPoints(sourceW, sourceH, pointCount)
      }

      canvas.width = targetWidth
      canvas.height = Math.max(24, Math.round((sourceH / sourceW) * targetWidth))
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      const scaleX = (canvas.width - 1) / Math.max(1, sourceW - 1)
      const scaleY = (canvas.height - 1) / Math.max(1, sourceH - 1)
      const radius = Math.max(1, Math.round((SAMPLE_WINDOW_PX / Math.max(1, sourceW)) * canvas.width))

      const nextPoints = pointsRef.current.map((point) => {
        const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(point.x * scaleX)))
        const cy = Math.max(0, Math.min(canvas.height - 1, Math.round(point.y * scaleY)))
        const xStart = Math.max(0, cx - radius)
        const xEnd = Math.min(canvas.width - 1, cx + radius)
        const yStart = Math.max(0, cy - radius)
        const yEnd = Math.min(canvas.height - 1, cy + radius)

        let r = 0
        let g = 0
        let b = 0
        let count = 0

        for (let y = yStart; y <= yEnd; y++) {
          for (let x = xStart; x <= xEnd; x++) {
            const index = (y * canvas.width + x) * 4
            r += data[index]
            g += data[index + 1]
            b += data[index + 2]
            count += 1
          }
        }

        return {
          ...point,
          color: toRgb(count > 0 ? r / count : 40, count > 0 ? g / count : 40, count > 0 ? b / count : 40),
        }
      })

      setSamplePoints(nextPoints)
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
  }, [cinematicEnabled, pointCount])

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

  const applyPointCount = () => {
    const next = Math.max(8, Math.min(80, Number(pointCountInput) || 8))
    setPointCount(next)
    setPointCountInput(String(next))
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">Canvas Adaptativo</h1>

        <div className="relative overflow-visible w-full transition-all duration-300" style={cinematicEnabled ? { background: 'linear-gradient(to bottom, rgba(9,9,9,0.96), rgba(9,9,9,1))' } : undefined}>
          {cinematicEnabled && ambientMode === 'anillo' && (
            <div className="pointer-events-none absolute inset-[-8%] z-0 overflow-visible">
              <div className="absolute left-[6%] top-[-10%] h-[30%] w-[88%] blur-[92px] opacity-85 mix-blend-screen" style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.topLeft, 0.54)} 0%, ${rgbToRgba(ringAmbient.top, 0.7)} 50%, ${rgbToRgba(ringAmbient.topRight, 0.54)} 100%)` }} />
              <div className="absolute left-[6%] bottom-[-10%] h-[30%] w-[88%] blur-[92px] opacity-82 mix-blend-screen" style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.bottom, 0.66)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }} />
              <div className="absolute left-[-10%] top-[6%] h-[88%] w-[34%] blur-[96px] opacity-88 mix-blend-screen" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.left, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 100%)` }} />
              <div className="absolute right-[-10%] top-[6%] h-[88%] w-[34%] blur-[96px] opacity-88 mix-blend-screen" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topRight, 0.52)} 0%, ${rgbToRgba(ringAmbient.right, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }} />
            </div>
          )}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} src="/videos/video_test_Iluminacion_cinematografica.mp4" className="w-full h-auto" controls={false} playsInline preload="metadata" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onClick={togglePlayPause} />

            {cinematicEnabled && (
              <div className="pointer-events-none absolute inset-0">
                {samplePoints.map((point) => (
                  <div
                    key={point.id}
                    className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-white/70 shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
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
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 items-center">
          <button onClick={togglePlayPause} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-full transition-colors">
            {isPlaying ? <><Pause className="h-5 w-5" />Pausar</> : <><Play className="h-5 w-5 ml-0.5" />Reproducir</>}
          </button>

          <button onClick={() => setCinematicEnabled(!cinematicEnabled)} className={`flex items-center gap-2 px-6 py-3 rounded-full transition-colors ${cinematicEnabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>
            <Sparkles className="h-5 w-5" />Iluminacion Cinematografica: {cinematicEnabled ? 'Activada' : 'Desactivada'}
          </button>

          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-3 flex-wrap justify-center">
            <label className="text-sm text-zinc-300">Cantidad de puntos</label>
            <input value={pointCountInput} onChange={(e) => setPointCountInput(e.target.value)} className="w-24 rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-center text-white outline-none" inputMode="numeric" />
            <button onClick={applyPointCount} className="rounded-lg bg-white px-4 py-2 text-sm text-black hover:bg-zinc-200">Aplicar</button>
            <span className="text-xs text-zinc-400">Activo: {pointCount} puntos</span>
          </div>

          <div className="text-center text-sm text-zinc-400 max-w-2xl">
            Esta version adapta el muestreo al numero de puntos que escribas. Menos puntos consume menos CPU; mas puntos detectan mas zonas del video.
          </div>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/35 p-1 flex-wrap justify-center">
            <button onClick={() => setAmbientMode('segmentado')} className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'segmentado' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Segmentado</button>
            <button onClick={() => setAmbientMode('anillo')} className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'anillo' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Anillo</button>
            <button onClick={() => setAmbientMode('pegado')} className={`rounded-full px-4 py-2 text-sm transition-colors ${ambientMode === 'pegado' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Pegado</button>
          </div>
        </div>
      </div>
    </div>
  )
}
