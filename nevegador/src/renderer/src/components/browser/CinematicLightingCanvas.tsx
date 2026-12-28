import { useEffect, useLayoutEffect, useRef } from 'react'
import type {
  CinematicLightingGeometry,
  CinematicLightingPoint,
  CinematicLightingState
} from '../../../../shared/cinematic-lighting'

interface CinematicLightingCanvasProps {
  state: CinematicLightingState
}

interface RgbColor {
  red: number
  green: number
  blue: number
}

function parseRgbColor(value: string): RgbColor {
  const match = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(value)
  if (!match) throw new Error('El navegador recibió un color cinematográfico no válido.')
  return {
    red: Number(match[1]),
    green: Number(match[2]),
    blue: Number(match[3])
  }
}

function toRgba(color: RgbColor, alpha: number): string {
  return `rgba(${color.red}, ${color.green}, ${color.blue}, ${alpha})`
}

function drawGlow(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
  color: RgbColor,
  strength: number
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, toRgba(color, strength))
  gradient.addColorStop(0.42, toRgba(color, strength * 0.42))
  gradient.addColorStop(1, toRgba(color, 0))
  context.fillStyle = gradient
  context.fillRect(0, 0, width, height)
}

function projectPoint(
  point: CinematicLightingPoint,
  geometry: CinematicLightingGeometry,
  width: number,
  height: number
): [number, number] {
  return [
    (point.x / geometry.sourceWidth) * width,
    height - point.y
  ]
}

function CinematicLightingCanvas({ state }: CinematicLightingCanvasProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef(state)
  const redrawRef = useRef<() => void>(() => {})

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      console.error('No se pudo iniciar el canvas de iluminación cinematográfica del navegador.')
      return
    }

    const draw = (): void => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (width <= 0 || height <= 0) return

      const scale = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.round(width * scale)
      const pixelHeight = Math.round(height * scale)
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }

      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.clearRect(0, 0, width, height)

      const lighting = stateRef.current
      if (!lighting.enabled || lighting.mode === 'off') return

      const colors = {
        left: parseRgbColor(lighting.leftColor),
        right: parseRgbColor(lighting.rightColor),
        top: parseRgbColor(lighting.topColor),
        bottom: parseRgbColor(lighting.bottomColor),
        topLeft: parseRgbColor(lighting.topLeftColor),
        topRight: parseRgbColor(lighting.topRightColor),
        bottomLeft: parseRgbColor(lighting.bottomLeftColor),
        bottomRight: parseRgbColor(lighting.bottomRightColor),
        center: parseRgbColor(lighting.centerColor)
      }
      const strength = lighting.mode === 'pegado' ? 0.34 : lighting.mode === 'segmentado' ? 0.28 : 0.23
      const geometry = lighting.geometry
      const fallbackPoints: CinematicLightingGeometry['points'] = {
        center: { x: width / 2, y: height / 2 },
        left: { x: 0, y: height / 2 },
        right: { x: width, y: height / 2 },
        top: { x: width / 2, y: 0 },
        bottom: { x: width / 2, y: height },
        topLeft: { x: 0, y: 0 },
        topRight: { x: width, y: 0 },
        bottomLeft: { x: 0, y: height },
        bottomRight: { x: width, y: height }
      }
      const fallbackGeometry: CinematicLightingGeometry = {
        sourceWidth: width,
        sourceHeight: height,
        glowOffset: 0,
        glowThickness: Math.max(height * 1.5, width * 0.48),
        points: fallbackPoints
      }
      const source = geometry ?? fallbackGeometry
      const points = {
        center: projectPoint(source.points.center, source, width, height),
        left: projectPoint(source.points.left, source, width, height),
        right: projectPoint(source.points.right, source, width, height),
        top: projectPoint(source.points.top, source, width, height),
        bottom: projectPoint(source.points.bottom, source, width, height),
        topLeft: projectPoint(source.points.topLeft, source, width, height),
        topRight: projectPoint(source.points.topRight, source, width, height),
        bottomLeft: projectPoint(source.points.bottomLeft, source, width, height),
        bottomRight: projectPoint(source.points.bottomRight, source, width, height)
      }
      const radius = Math.max(1, source.glowThickness)

      context.globalCompositeOperation = 'screen'
      if (lighting.mode === 'segmentado') {
        drawGlow(context, width, height, points.left[0], points.left[1], radius, colors.left, strength)
        drawGlow(
          context,
          width,
          height,
          points.right[0],
          points.right[1],
          radius,
          colors.right,
          strength
        )
      } else {
        const sidePoints: Array<[[number, number], RgbColor]> = [
          [points.topLeft, colors.topLeft],
          [points.top, colors.top],
          [points.topRight, colors.topRight],
          [points.left, colors.left],
          [points.right, colors.right],
          [points.bottomLeft, colors.bottomLeft],
          [points.bottom, colors.bottom],
          [points.bottomRight, colors.bottomRight]
        ]
        for (const [point, color] of sidePoints) {
          drawGlow(context, width, height, point[0], point[1], radius, color, strength)
        }
      }
      context.globalCompositeOperation = 'source-over'
    }

    redrawRef.current = draw
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    window.addEventListener('resize', draw)
    draw()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', draw)
      redrawRef.current = () => {}
    }
  }, [])

  useEffect(() => {
    stateRef.current = state
    redrawRef.current()
  }, [state])

  return <canvas aria-hidden="true" className="cinematic-light-canvas" ref={canvasRef} />
}

export default CinematicLightingCanvas
