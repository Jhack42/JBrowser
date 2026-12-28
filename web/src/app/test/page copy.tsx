'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

type Side = 'top' | 'right' | 'bottom' | 'left'

type SamplePoint = {
  id: string
  side: Side
  x: number
  y: number
  color: string
}

type EdgeColors = {
  top: string
  right: string
  bottom: string
  left: string
}

const FALLBACK_COLOR = 'rgb(40, 40, 40)'

// Ajusta este valor para subir/bajar la densidad de puntos en todos los lados.
const SAMPLE_POINT_DISTANCE_PX = 110
const SAMPLE_EDGE_INSET_PX = 20
const SAMPLE_WINDOW_PX = 18

const toRgb = (r: number, g: number, b: number) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`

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
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [samplePoints, setSamplePoints] = useState<SamplePoint[]>([])
  const [edgeColors, setEdgeColors] = useState<EdgeColors>({
    top: FALLBACK_COLOR,
    right: FALLBACK_COLOR,
    bottom: FALLBACK_COLOR,
    left: FALLBACK_COLOR,
  })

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

        const sideSum: Record<Side, { r: number; g: number; b: number; c: number }> = {
          top: { r: 0, g: 0, b: 0, c: 0 },
          right: { r: 0, g: 0, b: 0, c: 0 },
          bottom: { r: 0, g: 0, b: 0, c: 0 },
          left: { r: 0, g: 0, b: 0, c: 0 },
        }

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

          sideSum[point.side].r += sr
          sideSum[point.side].g += sg
          sideSum[point.side].b += sb
          sideSum[point.side].c += 1

          return {
            ...point,
            color: toRgb(sr, sg, sb),
          }
        })

        setSamplePoints(nextPoints)
        setEdgeColors({
          top: sideSum.top.c ? toRgb(sideSum.top.r / sideSum.top.c, sideSum.top.g / sideSum.top.c, sideSum.top.b / sideSum.top.c) : FALLBACK_COLOR,
          right: sideSum.right.c ? toRgb(sideSum.right.r / sideSum.right.c, sideSum.right.g / sideSum.right.c, sideSum.right.b / sideSum.right.c) : FALLBACK_COLOR,
          bottom: sideSum.bottom.c ? toRgb(sideSum.bottom.r / sideSum.bottom.c, sideSum.bottom.g / sideSum.bottom.c, sideSum.bottom.b / sideSum.bottom.c) : FALLBACK_COLOR,
          left: sideSum.left.c ? toRgb(sideSum.left.r / sideSum.left.c, sideSum.left.g / sideSum.left.c, sideSum.left.b / sideSum.left.c) : FALLBACK_COLOR,
        })
      } catch (err) {
        console.error('Error sampling video colors:', err)
      }
    }

    sample()
    cinematicIntervalRef.current = setInterval(sample, 500)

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

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">Test de Iluminacion Cinematografica</h1>

        <div
          className={`relative w-full transition-all duration-1000 ${cinematicEnabled ? 'py-12 px-16' : ''}`}
          style={cinematicEnabled ? { background: '#000' } : undefined}
        >
          {cinematicEnabled && (
            <div
              className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-1000"
              style={{
                background: `
                  radial-gradient(ellipse 620px 340px at 50% 0%, ${edgeColors.top}42 0%, transparent 62%),
                  radial-gradient(ellipse 470px 420px at 0% 50%, ${edgeColors.left}38 0%, transparent 58%),
                  radial-gradient(ellipse 470px 420px at 100% 50%, ${edgeColors.right}38 0%, transparent 58%),
                  radial-gradient(ellipse 620px 340px at 50% 100%, ${edgeColors.bottom}34 0%, transparent 62%)
                `,
                filter: 'blur(90px)',
              }}
            />
          )}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video
              ref={videoRef}
              src="/videos/video_test_Iluminacion_cinematografica.mp4"
              className="w-full h-auto"
              controls={false}
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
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
        </div>
      </div>
    </div>
  )
}
