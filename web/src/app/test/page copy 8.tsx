'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

type Side = 'top' | 'right' | 'bottom' | 'left'
type AmbientMode = 'segmentado' | 'anillo' | 'pegado'
type RenderMode = 'canvas2d' | 'webgl' | 'css'
type Canvas2DQuality = 'adaptativo' | 'bajo' | 'medio' | 'alto'

type SamplePoint = {
  id: string
  side: Side
  x: number
  y: number
  r: number
  g: number
  b: number
  color: string
}

type PerformanceProfile = {
  pointDistancePx: number
  edgeInsetPx: number
  sampleWindowPx: number
  sampleIntervalMs: number
  targetWidth: number
  renderEveryNthHalo: number
  showCornerGlows: boolean
}

type WebGlBundle = {
  gl: WebGLRenderingContext
  program: WebGLProgram
  positionBuffer: WebGLBuffer
  texture: WebGLTexture
  positionLocation: number
  videoLocation: WebGLUniformLocation | null
  innerRectLocation: WebGLUniformLocation | null
  glowStrengthLocation: WebGLUniformLocation | null
}

const FALLBACK_COLOR = 'rgb(40, 40, 40)'
const CSS_MODE_COLOR = 'rgb(106, 139, 255)'
const COLOR_CHANGE_THRESHOLD = 24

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

function buildPerimeterPoints(videoWidth: number, videoHeight: number, profile: PerformanceProfile) {
  const xs = getEvenPositions(videoWidth, profile.edgeInsetPx, profile.pointDistancePx)
  const ys = getEvenPositions(videoHeight, profile.edgeInsetPx, profile.pointDistancePx)
  const points: Array<{ side: Side; x: number; y: number }> = []
  xs.forEach((x) => points.push({ side: 'top', x, y: ys[0] }))
  for (let i = 1; i < ys.length - 1; i++) points.push({ side: 'right', x: xs[xs.length - 1], y: ys[i] })
  xs.slice().reverse().forEach((x) => points.push({ side: 'bottom', x, y: ys[ys.length - 1] }))
  for (let i = ys.length - 2; i > 0; i--) points.push({ side: 'left', x: xs[0], y: ys[i] })
  return points.map((p, i) => ({ id: `${p.side}-${i}`, ...p }))
}

function getPerformanceProfile(isLowPower: boolean, quality: Canvas2DQuality): PerformanceProfile {
  if (quality === 'bajo') return { pointDistancePx: 200, edgeInsetPx: 24, sampleWindowPx: 8, sampleIntervalMs: 260, targetWidth: 56, renderEveryNthHalo: 2, showCornerGlows: false }
  if (quality === 'medio') return { pointDistancePx: 140, edgeInsetPx: 22, sampleWindowPx: 12, sampleIntervalMs: 160, targetWidth: 88, renderEveryNthHalo: 1, showCornerGlows: !isLowPower }
  if (quality === 'alto') return { pointDistancePx: 96, edgeInsetPx: 18, sampleWindowPx: 20, sampleIntervalMs: 80, targetWidth: 144, renderEveryNthHalo: 1, showCornerGlows: true }
  if (isLowPower) return { pointDistancePx: 170, edgeInsetPx: 24, sampleWindowPx: 10, sampleIntervalMs: 220, targetWidth: 64, renderEveryNthHalo: 2, showCornerGlows: false }
  return { pointDistancePx: 110, edgeInsetPx: 20, sampleWindowPx: 18, sampleIntervalMs: 90, targetWidth: 128, renderEveryNthHalo: 1, showCornerGlows: true }
}

function createShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createWebGlBundle(canvas: HTMLCanvasElement): WebGlBundle | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) return null
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, `attribute vec2 a_position; varying vec2 v_uv; void main(){ v_uv=(a_position+1.0)*0.5; gl_Position=vec4(a_position,0.0,1.0); }`)
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 v_uv; uniform sampler2D u_video; uniform vec4 u_innerRect; uniform float u_glowStrength; vec3 sampleEdge(vec2 uv){ vec2 a=u_innerRect.xy; vec2 b=u_innerRect.zw; vec2 c=clamp(uv,a,b); vec2 local=(c-a)/max(b-a,vec2(0.0001)); vec2 tex=vec2(local.x,1.0-local.y); vec3 p0=texture2D(u_video,tex).rgb; vec3 p1=texture2D(u_video,mix(tex,vec2(0.5,tex.y),0.08)).rgb; vec3 p2=texture2D(u_video,mix(tex,vec2(tex.x,0.5),0.08)).rgb; return p0*0.55+p1*0.225+p2*0.225; } void main(){ vec2 a=u_innerRect.xy; vec2 b=u_innerRect.zw; bool inside=v_uv.x>=a.x&&v_uv.x<=b.x&&v_uv.y>=a.y&&v_uv.y<=b.y; if(inside){ gl_FragColor=vec4(0.0); return; } vec2 nearest=clamp(v_uv,a,b); float dist=distance(v_uv,nearest); float glow=smoothstep(0.34,0.02,dist); vec3 color=sampleEdge(v_uv); gl_FragColor=vec4(color,glow*u_glowStrength); }`)
  if (!vertexShader || !fragmentShader) return null
  const program = gl.createProgram()
  const positionBuffer = gl.createBuffer()
  const texture = gl.createTexture()
  if (!program || !positionBuffer || !texture) return null
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
  return { gl, program, positionBuffer, texture, positionLocation: gl.getAttribLocation(program, 'a_position'), videoLocation: gl.getUniformLocation(program, 'u_video'), innerRectLocation: gl.getUniformLocation(program, 'u_innerRect'), glowStrengthLocation: gl.getUniformLocation(program, 'u_glowStrength') }
}

export default function TestPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const webglCanvasRef = useRef<HTMLCanvasElement>(null)
  const sampleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const webglFrameRef = useRef<number | null>(null)
  const webglBundleRef = useRef<WebGlBundle | null>(null)
  const pointsRef = useRef<Array<{ id: string; side: Side; x: number; y: number }>>([])
  const sourceSizeRef = useRef({ w: 0, h: 0 })
  const sampleCacheRef = useRef<SamplePoint[]>([])

  const [isPlaying, setIsPlaying] = useState(false)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('anillo')
  const [renderMode, setRenderMode] = useState<RenderMode>('canvas2d')
  const [canvas2dQuality, setCanvas2dQuality] = useState<Canvas2DQuality>('adaptativo')
  const [samplePoints, setSamplePoints] = useState<SamplePoint[]>([])
  const [isLowPowerDevice, setIsLowPowerDevice] = useState(false)
  const [webglSupported, setWebglSupported] = useState(true)

  const performanceProfile = useMemo(() => getPerformanceProfile(isLowPowerDevice, canvas2dQuality), [canvas2dQuality, isLowPowerDevice])
  const useCanvasSampling = cinematicEnabled && renderMode === 'canvas2d'
  const useWebGlAmbient = cinematicEnabled && renderMode === 'webgl' && webglSupported
  const useCssAmbient = cinematicEnabled && (renderMode === 'css' || (renderMode === 'webgl' && !webglSupported))

  const renderedSamplePoints = useMemo(() => {
    if (performanceProfile.renderEveryNthHalo <= 1) return samplePoints
    return samplePoints.filter((_, index) => index % performanceProfile.renderEveryNthHalo === 0)
  }, [performanceProfile.renderEveryNthHalo, samplePoints])

  const ringAmbient = useMemo(() => {
    if (!useCanvasSampling || samplePoints.length === 0) {
      const base = useCssAmbient ? CSS_MODE_COLOR : FALLBACK_COLOR
      return { top: base, right: base, bottom: base, left: base, topLeft: base, topRight: base, bottomLeft: base, bottomRight: base }
    }
    const sums: Record<Side, { r: number; g: number; b: number; count: number }> = {
      top: { r: 0, g: 0, b: 0, count: 0 }, right: { r: 0, g: 0, b: 0, count: 0 }, bottom: { r: 0, g: 0, b: 0, count: 0 }, left: { r: 0, g: 0, b: 0, count: 0 },
    }
    samplePoints.forEach((point) => {
      const bucket = sums[point.side]
      bucket.r += point.r
      bucket.g += point.g
      bucket.b += point.b
      bucket.count += 1
    })
    const avg = (side: Side) => {
      const b = sums[side]
      if (b.count === 0) return FALLBACK_COLOR
      return toRgb(b.r / b.count, b.g / b.count, b.b / b.count)
    }
    const top = avg('top')
    const right = avg('right')
    const bottom = avg('bottom')
    const left = avg('left')
    return { top, right, bottom, left, topLeft: mixRgb(top, left), topRight: mixRgb(top, right), bottomLeft: mixRgb(bottom, left), bottomRight: mixRgb(bottom, right) }
  }, [samplePoints, useCanvasSampling, useCssAmbient])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const nav = navigator as Navigator & { deviceMemory?: number }
    const low = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900 || (navigator.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4
    setIsLowPowerDevice(low)
  }, [])

  useEffect(() => {
    const clearSampleTimer = () => {
      if (sampleTimerRef.current) {
        clearTimeout(sampleTimerRef.current)
        sampleTimerRef.current = null
      }
    }

    clearSampleTimer()
    if (!useCanvasSampling) return

    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    let cancelled = false

    const sample = () => {
      if (cancelled || document.hidden) return
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return
      const sourceW = video.videoWidth
      const sourceH = video.videoHeight

      if (sourceSizeRef.current.w !== sourceW || sourceSizeRef.current.h !== sourceH) {
        sourceSizeRef.current = { w: sourceW, h: sourceH }
        pointsRef.current = buildPerimeterPoints(sourceW, sourceH, performanceProfile)
        sampleCacheRef.current = []
        setSamplePoints(pointsRef.current.map((p) => ({ ...p, r: 40, g: 40, b: 40, color: FALLBACK_COLOR })))
      }

      const targetWidth = performanceProfile.targetWidth
      const targetHeight = Math.max(24, Math.round((sourceH / sourceW) * targetWidth))
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth
        canvas.height = targetHeight
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      const scaleX = (canvas.width - 1) / Math.max(1, sourceW - 1)
      const scaleY = (canvas.height - 1) / Math.max(1, sourceH - 1)
      const radius = Math.max(1, Math.round((performanceProfile.sampleWindowPx / Math.max(1, sourceW)) * canvas.width))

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
            c += 1
          }
        }
        const nr = c > 0 ? r / c : 40
        const ng = c > 0 ? g / c : 40
        const nb = c > 0 ? b / c : 40
        return { ...point, r: nr, g: ng, b: nb, color: toRgb(nr, ng, nb) }
      })

      const previous = sampleCacheRef.current
      const changed = previous.length !== nextPoints.length || nextPoints.some((point, index) => {
        const before = previous[index]
        if (!before) return true
        return Math.abs(point.r - before.r) + Math.abs(point.g - before.g) + Math.abs(point.b - before.b) > COLOR_CHANGE_THRESHOLD
      })

      if (changed) {
        sampleCacheRef.current = nextPoints
        setSamplePoints(nextPoints)
      }
    }

    const schedule = () => {
      clearSampleTimer()
      if (cancelled || video.paused || video.ended || document.hidden) return
      sampleTimerRef.current = setTimeout(() => {
        sample()
        schedule()
      }, performanceProfile.sampleIntervalMs)
    }

    const handlePlay = () => { sample(); schedule() }
    const handlePause = () => { clearSampleTimer(); sample() }
    const handleSeeked = () => { sample(); if (!video.paused && !video.ended) schedule() }
    const handleVisibility = () => {
      if (document.hidden) return clearSampleTimer()
      sample()
      if (!video.paused && !video.ended) schedule()
    }

    sample()
    if (!video.paused && !video.ended) schedule()
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('seeked', handleSeeked)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      cancelled = true
      clearSampleTimer()
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('seeked', handleSeeked)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [performanceProfile, useCanvasSampling])

  useEffect(() => {
    if (!cinematicEnabled || renderMode !== 'webgl') {
      if (webglFrameRef.current) {
        cancelAnimationFrame(webglFrameRef.current)
        webglFrameRef.current = null
      }
      return
    }

    const video = videoRef.current
    const canvas = webglCanvasRef.current
    if (!video || !canvas) return

    let bundle = webglBundleRef.current
    if (!bundle) {
      bundle = createWebGlBundle(canvas)
      webglBundleRef.current = bundle
      setWebglSupported(Boolean(bundle))
    }
    if (!bundle) return

    let cancelled = false

    const renderFrame = () => {
      if (cancelled || document.hidden) return
      const parent = canvas.parentElement
      const width = parent?.clientWidth ?? canvas.clientWidth
      const height = parent?.clientHeight ?? canvas.clientHeight
      if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width
        canvas.height = height
      }

      const { gl, program, positionBuffer, texture, positionLocation, videoLocation, innerRectLocation, glowStrengthLocation } = bundle
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
        gl.enableVertexAttribArray(positionLocation)
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video) } catch {}
        if (videoLocation) gl.uniform1i(videoLocation, 0)
        if (innerRectLocation) gl.uniform4f(innerRectLocation, 0.08, 0.1, 0.92, 0.9)
        if (glowStrengthLocation) gl.uniform1f(glowStrengthLocation, isLowPowerDevice ? 0.72 : 0.94)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      }
      if (!video.paused && !video.ended) webglFrameRef.current = requestAnimationFrame(renderFrame)
    }

    const restart = () => {
      if (webglFrameRef.current) cancelAnimationFrame(webglFrameRef.current)
      webglFrameRef.current = requestAnimationFrame(renderFrame)
    }

    const handleVisibility = () => {
      if (document.hidden) {
        if (webglFrameRef.current) cancelAnimationFrame(webglFrameRef.current)
        webglFrameRef.current = null
      } else {
        restart()
      }
    }

    restart()
    video.addEventListener('play', restart)
    video.addEventListener('seeked', restart)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      cancelled = true
      if (webglFrameRef.current) {
        cancelAnimationFrame(webglFrameRef.current)
        webglFrameRef.current = null
      }
      video.removeEventListener('play', restart)
      video.removeEventListener('seeked', restart)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [cinematicEnabled, isLowPowerDevice, renderMode])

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

  const modeDescription = renderMode === 'canvas2d'
    ? `Canvas 2D usa lectura real de color. Calidad: ${canvas2dQuality}. Perfil: ${isLowPowerDevice ? 'movil / bajo consumo' : 'completo'}.`
    : renderMode === 'webgl'
      ? (webglSupported ? 'WebGL usa un canvas acelerado por GPU para el halo alrededor del video.' : 'WebGL no esta disponible aqui. Se usa CSS-only como respaldo.')
      : 'CSS-only usa blur y compositing del navegador. Es el modo mas liviano.'

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">Test de Iluminacion Cinematografica</h1>

        <div className="relative overflow-visible w-full transition-all duration-300" style={cinematicEnabled ? { background: 'linear-gradient(to bottom, rgba(9,9,9,0.96), rgba(9,9,9,1))' } : undefined}>
          {useCanvasSampling && ambientMode !== 'pegado' && (
            <div className="pointer-events-none absolute inset-[-8%] z-0 overflow-visible">
              {ambientMode === 'segmentado' ? (
                <>
                  <div className={`absolute left-[-10%] top-[8%] h-[84%] w-[34%] opacity-85 mix-blend-screen ${isLowPowerDevice ? 'blur-[64px]' : 'blur-[96px]'}`} style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(ringAmbient.left, 0.76)} 0%, ${rgbToRgba(ringAmbient.left, 0.26)} 42%, transparent 76%)` }} />
                  <div className={`absolute right-[-10%] top-[8%] h-[84%] w-[34%] opacity-85 mix-blend-screen ${isLowPowerDevice ? 'blur-[64px]' : 'blur-[96px]'}`} style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(ringAmbient.right, 0.76)} 0%, ${rgbToRgba(ringAmbient.right, 0.26)} 42%, transparent 76%)` }} />
                </>
              ) : (
                <>
                  <div className={`absolute left-[6%] top-[-10%] h-[30%] w-[88%] opacity-85 mix-blend-screen ${isLowPowerDevice ? 'blur-[58px]' : 'blur-[92px]'}`} style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.topLeft, 0.54)} 0%, ${rgbToRgba(ringAmbient.top, 0.7)} 50%, ${rgbToRgba(ringAmbient.topRight, 0.54)} 100%)` }} />
                  <div className={`absolute left-[6%] bottom-[-10%] h-[30%] w-[88%] opacity-82 mix-blend-screen ${isLowPowerDevice ? 'blur-[58px]' : 'blur-[92px]'}`} style={{ background: `linear-gradient(to right, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.bottom, 0.66)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }} />
                  <div className={`absolute left-[-10%] top-[6%] h-[88%] w-[34%] opacity-88 mix-blend-screen ${isLowPowerDevice ? 'blur-[64px]' : 'blur-[96px]'}`} style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topLeft, 0.52)} 0%, ${rgbToRgba(ringAmbient.left, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomLeft, 0.52)} 100%)` }} />
                  <div className={`absolute right-[-10%] top-[6%] h-[88%] w-[34%] opacity-88 mix-blend-screen ${isLowPowerDevice ? 'blur-[64px]' : 'blur-[96px]'}`} style={{ background: `linear-gradient(to bottom, ${rgbToRgba(ringAmbient.topRight, 0.52)} 0%, ${rgbToRgba(ringAmbient.right, 0.74)} 50%, ${rgbToRgba(ringAmbient.bottomRight, 0.52)} 100%)` }} />
                  {performanceProfile.showCornerGlows && <>
                    <div className="absolute left-[-8%] top-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-86 mix-blend-screen" style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.topLeft, 0.74)} 0%, transparent 72%)` }} />
                    <div className="absolute right-[-8%] top-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-86 mix-blend-screen" style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.topRight, 0.74)} 0%, transparent 72%)` }} />
                    <div className="absolute left-[-8%] bottom-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-84 mix-blend-screen" style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.bottomLeft, 0.72)} 0%, transparent 72%)` }} />
                    <div className="absolute right-[-8%] bottom-[-8%] h-[34%] w-[34%] rounded-full blur-[90px] opacity-84 mix-blend-screen" style={{ background: `radial-gradient(circle, ${rgbToRgba(ringAmbient.bottomRight, 0.72)} 0%, transparent 72%)` }} />
                  </>}
                </>
              )}
            </div>
          )}

          {useCanvasSampling && ambientMode === 'pegado' && (
            <div className="pointer-events-none absolute inset-0 z-20 overflow-visible">
              {renderedSamplePoints.map((point) => {
                const w = Math.max(1, sourceSizeRef.current.w)
                const h = Math.max(1, sourceSizeRef.current.h)
                const px = (point.x / w) * 100
                const py = (point.y / h) * 100
                const style = point.side === 'top' ? { left: `${px}%`, top: '0%', width: '18%', height: '50%' } : point.side === 'bottom' ? { left: `${px}%`, top: '100%', width: '18%', height: '50%' } : point.side === 'left' ? { left: '0%', top: `${py}%`, width: '24%', height: '32%' } : { left: '100%', top: `${py}%`, width: '24%', height: '32%' }
                return <div key={point.id} className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full opacity-90 mix-blend-screen ${isLowPowerDevice ? 'blur-[36px]' : 'blur-[60px]'}`} style={{ ...style, background: `radial-gradient(circle, ${rgbToRgba(point.color, isLowPowerDevice ? 0.62 : 0.82)} 0%, ${rgbToRgba(point.color, isLowPowerDevice ? 0.18 : 0.3)} 40%, transparent 72%)` }} />
              })}
            </div>
          )}

          {useWebGlAmbient && <canvas ref={webglCanvasRef} className="pointer-events-none absolute inset-[-6%] z-0 h-[112%] w-[112%]" />}

          {useCssAmbient && (
            <div className="pointer-events-none absolute inset-[-8%] z-0 overflow-visible">
              <div className="absolute left-[6%] top-[-10%] h-[28%] w-[88%] blur-[88px] opacity-80 mix-blend-screen" style={{ background: `linear-gradient(to right, ${rgbToRgba(CSS_MODE_COLOR, 0.32)} 0%, ${rgbToRgba(CSS_MODE_COLOR, 0.58)} 50%, ${rgbToRgba(CSS_MODE_COLOR, 0.32)} 100%)` }} />
              <div className="absolute left-[6%] bottom-[-10%] h-[28%] w-[88%] blur-[88px] opacity-74 mix-blend-screen" style={{ background: `linear-gradient(to right, ${rgbToRgba(CSS_MODE_COLOR, 0.28)} 0%, ${rgbToRgba(CSS_MODE_COLOR, 0.52)} 50%, ${rgbToRgba(CSS_MODE_COLOR, 0.28)} 100%)` }} />
              <div className="absolute left-[-8%] top-[6%] h-[88%] w-[28%] blur-[92px] opacity-76 mix-blend-screen" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(CSS_MODE_COLOR, 0.24)} 0%, ${rgbToRgba(CSS_MODE_COLOR, 0.48)} 50%, ${rgbToRgba(CSS_MODE_COLOR, 0.24)} 100%)` }} />
              <div className="absolute right-[-8%] top-[6%] h-[88%] w-[28%] blur-[92px] opacity-76 mix-blend-screen" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(CSS_MODE_COLOR, 0.24)} 0%, ${rgbToRgba(CSS_MODE_COLOR, 0.48)} 50%, ${rgbToRgba(CSS_MODE_COLOR, 0.24)} 100%)` }} />
            </div>
          )}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} src="/videos/video_test_Iluminacion_cinematografica.mp4" className="w-full h-auto" controls={false} playsInline preload="metadata" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onClick={togglePlayPause} />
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

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/35 p-1 flex-wrap justify-center">
            <button onClick={() => setRenderMode('canvas2d')} className={`rounded-full px-4 py-2 text-sm transition-colors ${renderMode === 'canvas2d' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Canvas 2D</button>
            <button onClick={() => setRenderMode('webgl')} className={`rounded-full px-4 py-2 text-sm transition-colors ${renderMode === 'webgl' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>WebGL</button>
            <button onClick={() => setRenderMode('css')} className={`rounded-full px-4 py-2 text-sm transition-colors ${renderMode === 'css' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'}`}>CSS-only</button>
          </div>

          {renderMode === 'canvas2d' && (
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/35 p-1 flex-wrap justify-center">
              <button onClick={() => setCanvas2dQuality('adaptativo')} className={`rounded-full px-4 py-2 text-sm transition-colors ${canvas2dQuality === 'adaptativo' ? 'bg-emerald-500 text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Adaptativo</button>
              <button onClick={() => setCanvas2dQuality('bajo')} className={`rounded-full px-4 py-2 text-sm transition-colors ${canvas2dQuality === 'bajo' ? 'bg-emerald-500 text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Bajo</button>
              <button onClick={() => setCanvas2dQuality('medio')} className={`rounded-full px-4 py-2 text-sm transition-colors ${canvas2dQuality === 'medio' ? 'bg-emerald-500 text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Medio</button>
              <button onClick={() => setCanvas2dQuality('alto')} className={`rounded-full px-4 py-2 text-sm transition-colors ${canvas2dQuality === 'alto' ? 'bg-emerald-500 text-black' : 'text-zinc-300 hover:bg-white/10'}`}>Alto</button>
            </div>
          )}

          <div className="text-center text-sm text-zinc-400 max-w-2xl">{modeDescription}</div>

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
