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

// Ajusta este valor para subir/bajar la densidad de puntos en todos los lados.
const SAMPLE_POINT_DISTANCE_PX = 110
const SAMPLE_EDGE_INSET_PX = 20
const SAMPLE_WINDOW_PX = 18
const SAMPLE_INTERVAL_MS = 90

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

export default function TestPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cinematicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const sourceSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('anillo')
  const [samplePoints, setSamplePoints] = useState<SamplePoint[]>([])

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
    if (cinematicIntervalRef.current) {
      clearInterval(cinematicIntervalRef.current)
      cinematicIntervalRef.current = null
    }

    if (!cinematicEnabled) return

    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    const sample = () => {
      try {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return

        const sourceW = video.videoWidth
        const sourceH = video.videoHeight

        if (sourceSizeRef.current.w !== sourceW || sourceSizeRef.current.h !== sourceH) {
          sourceSizeRef.current = { w: sourceW, h: sourceH }
          pointsRef.current = buildPerimeterPoints(sourceW, sourceH)
          setSamplePoints(pointsRef.current.map((p) => ({ ...p, color: FALLBACK_COLOR })))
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

        const nextPoints: SamplePoint[] = pointsRef.current.map((point) => {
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

          const sr = c > 0 ? r / c : 40
          const sg = c > 0 ? g / c : 40
          const sb = c > 0 ? b / c : 40

          return {
            ...point,
            color: toRgb(sr, sg, sb),
          }
        })

        setSamplePoints(nextPoints)
      } catch (err) {
        console.error('Error sampling video colors:', err)
      }
    }

    sample()
    cinematicIntervalRef.current = setInterval(sample, SAMPLE_INTERVAL_MS)

    return () => {
      if (cinematicIntervalRef.current) clearInterval(cinematicIntervalRef.current)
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
              src="/videos/video2.mp4"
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
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 items-center">
          <div className="w-full max-w-3xl rounded-xl border border-white/10 bg-black/35 px-4 py-3">
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0)}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="w-full accent-red-500"
              aria-label="Linea de tiempo del video"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-zinc-300">
              <span>{formatTime(currentTime)}</span>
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






