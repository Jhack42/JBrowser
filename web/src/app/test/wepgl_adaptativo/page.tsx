'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

type Side = 'top' | 'right' | 'bottom' | 'left'

type SampleMarker = {
  id: string
  side: Side
  x: number
  y: number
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
  sampleCountLocation: WebGLUniformLocation | null
}

type InnerRect = { left: number; top: number; right: number; bottom: number }

const DEFAULT_INNER_RECT: InnerRect = { left: 0.09, top: 0.09, right: 0.91, bottom: 0.91 }
const SAMPLE_EDGE_UV = 1
const SAMPLE_STEP_UV = 3
const MAX_SHADER_SAMPLES = 9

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

function buildContourMarkers(sampleCount: number) {
  const points = Math.max(1, sampleCount)
  const markers: SampleMarker[] = []
  const positions = points === 1 ? [0.5] : Array.from({ length: points }, (_, index) => index / (points - 1))
  const edgeInsetX = DEFAULT_INNER_RECT.left * 100 + SAMPLE_EDGE_UV
  const edgeInsetRight = DEFAULT_INNER_RECT.right * 100 - SAMPLE_EDGE_UV
  const edgeInsetTop = DEFAULT_INNER_RECT.top * 100 + SAMPLE_EDGE_UV
  const edgeInsetBottom = DEFAULT_INNER_RECT.bottom * 100 - SAMPLE_EDGE_UV
  const stepX = SAMPLE_STEP_UV
  const stepY = SAMPLE_STEP_UV
  const halfRange = Math.floor(points / 2)

  positions.forEach((position, index) => {
    const verticalPercent = DEFAULT_INNER_RECT.top * 100 + position * (DEFAULT_INNER_RECT.bottom * 100 - DEFAULT_INNER_RECT.top * 100)
    const horizontalPercent = DEFAULT_INNER_RECT.left * 100 + position * (DEFAULT_INNER_RECT.right * 100 - DEFAULT_INNER_RECT.left * 100)

    for (let offsetIndex = 0; offsetIndex < points; offsetIndex++) {
      const centered = offsetIndex - halfRange
      const offsetPercent = centered * stepX

      markers.push({
        id: `left-${index}-${offsetIndex}`,
        side: 'left',
        x: edgeInsetX,
        y: Math.max(DEFAULT_INNER_RECT.top * 100, Math.min(DEFAULT_INNER_RECT.bottom * 100, verticalPercent + centered * stepY)),
      })
      markers.push({
        id: `right-${index}-${offsetIndex}`,
        side: 'right',
        x: edgeInsetRight,
        y: Math.max(DEFAULT_INNER_RECT.top * 100, Math.min(DEFAULT_INNER_RECT.bottom * 100, verticalPercent + centered * stepY)),
      })
      markers.push({
        id: `top-${index}-${offsetIndex}`,
        side: 'top',
        x: Math.max(DEFAULT_INNER_RECT.left * 100, Math.min(DEFAULT_INNER_RECT.right * 100, horizontalPercent + offsetPercent)),
        y: edgeInsetTop,
      })
      markers.push({
        id: `bottom-${index}-${offsetIndex}`,
        side: 'bottom',
        x: Math.max(DEFAULT_INNER_RECT.left * 100, Math.min(DEFAULT_INNER_RECT.right * 100, horizontalPercent + offsetPercent)),
        y: edgeInsetBottom,
      })
    }
  })

  return markers
}

function computeInnerRectUv(video: HTMLVideoElement, canvas: HTMLCanvasElement): InnerRect {
  const videoRect = video.getBoundingClientRect()
  const canvasRect = canvas.getBoundingClientRect()
  if (canvasRect.width <= 0 || canvasRect.height <= 0 || videoRect.width <= 0 || videoRect.height <= 0) return DEFAULT_INNER_RECT

  const left = (videoRect.left - canvasRect.left) / canvasRect.width
  const right = (videoRect.right - canvasRect.left) / canvasRect.width
  const top = (videoRect.top - canvasRect.top) / canvasRect.height
  const bottom = (videoRect.bottom - canvasRect.top) / canvasRect.height

  return {
    left: Math.max(0, Math.min(1, left)),
    top: Math.max(0, Math.min(1, top)),
    right: Math.max(0, Math.min(1, right)),
    bottom: Math.max(0, Math.min(1, bottom)),
  }
}

function createWebGlBundle(canvas: HTMLCanvasElement): WebGlBundle | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) return null

  const vertexShader = createShader(
    gl,
    gl.VERTEX_SHADER,
    `attribute vec2 a_position; varying vec2 v_uv; void main(){ v_uv=(a_position+1.0)*0.5; gl_Position=vec4(a_position,0.0,1.0); }`,
  )

  const fragmentShader = createShader(
    gl,
    gl.FRAGMENT_SHADER,
    `precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_video;
    uniform vec4 u_innerRect;
    uniform float u_glowStrength;
    uniform float u_sampleCount;

    const int MAX_SAMPLES = 9;

    float sat(float x){ return clamp(x, 0.0, 1.0); }

    vec3 sampleLeftEdge(float y){
      float yy = sat(y);
      vec3 total = vec3(0.0);
      float weight = 0.0;
      int tapIndex = 0;
      for (int iy = -1; iy <= 1; iy++) {
        for (int ix = 0; ix <= 2; ix++) {
          if (float(tapIndex) < u_sampleCount) {
            float fy = float(iy) * 0.025;
            float fx = float(ix) * 0.02;
            total += texture2D(u_video, vec2(0.01 + fx, sat(yy + fy))).rgb;
            weight += 1.0;
          }
          tapIndex++;
        }
      }
      return total / max(weight, 1.0);
    }

    vec3 sampleRightEdge(float y){
      float yy = sat(y);
      vec3 total = vec3(0.0);
      float weight = 0.0;
      int tapIndex = 0;
      for (int iy = -1; iy <= 1; iy++) {
        for (int ix = 0; ix <= 2; ix++) {
          if (float(tapIndex) < u_sampleCount) {
            float fy = float(iy) * 0.025;
            float fx = float(ix) * 0.02;
            total += texture2D(u_video, vec2(0.99 - fx, sat(yy + fy))).rgb;
            weight += 1.0;
          }
          tapIndex++;
        }
      }
      return total / max(weight, 1.0);
    }

    vec3 sampleTopEdge(float x){
      float xx = sat(x);
      vec3 total = vec3(0.0);
      float weight = 0.0;
      int tapIndex = 0;
      for (int iy = 0; iy <= 2; iy++) {
        for (int ix = -1; ix <= 1; ix++) {
          if (float(tapIndex) < u_sampleCount) {
            float fy = float(iy) * 0.02;
            float fx = float(ix) * 0.025;
            total += texture2D(u_video, vec2(sat(xx + fx), 0.01 + fy)).rgb;
            weight += 1.0;
          }
          tapIndex++;
        }
      }
      return total / max(weight, 1.0);
    }

    vec3 sampleBottomEdge(float x){
      float xx = sat(x);
      vec3 total = vec3(0.0);
      float weight = 0.0;
      int tapIndex = 0;
      for (int iy = 0; iy <= 2; iy++) {
        for (int ix = -1; ix <= 1; ix++) {
          if (float(tapIndex) < u_sampleCount) {
            float fy = float(iy) * 0.02;
            float fx = float(ix) * 0.025;
            total += texture2D(u_video, vec2(sat(xx + fx), 0.99 - fy)).rgb;
            weight += 1.0;
          }
          tapIndex++;
        }
      }
      return total / max(weight, 1.0);
    }

    float ellipseGlow(vec2 uv, vec2 center, vec2 radius){
      vec2 p = (uv - center) / max(radius, vec2(0.0001));
      float d = dot(p, p);
      return exp(-d * 2.8);
    }

    void addHalo(
      inout vec3 accumColor,
      inout float accumAlpha,
      vec2 fragUv,
      vec2 haloCenter,
      vec2 haloRadius,
      vec3 haloColor,
      float intensity
    ){
      float g = ellipseGlow(fragUv, haloCenter, haloRadius) * intensity;
      accumColor += haloColor * g;
      accumAlpha += g;
    }

    void main(){
      vec2 a = u_innerRect.xy;
      vec2 b = u_innerRect.zw;

      bool inside = v_uv.x >= a.x && v_uv.x <= b.x && v_uv.y >= a.y && v_uv.y <= b.y;
      if (inside) {
        gl_FragColor = vec4(0.0);
        return;
      }

      vec3 accumColor = vec3(0.0);
      float accumAlpha = 0.0;
      float count = max(1.0, u_sampleCount);
      float denom = max(1.0, count - 1.0);

      for (int i = 0; i < MAX_SAMPLES; i++) {
        float fi = float(i);
        if (fi >= count) break;

        float t = count == 1.0 ? 0.5 : fi / denom;

        {
          float x = mix(a.x, b.x, t);
          vec3 color = sampleTopEdge(t);
          vec2 center = vec2(x, a.y - 0.03);
          vec2 radius = vec2(0.10, 0.17);
          addHalo(accumColor, accumAlpha, v_uv, center, radius, color, 0.85);
        }

        {
          float x = mix(a.x, b.x, t);
          vec3 color = sampleBottomEdge(t);
          vec2 center = vec2(x, b.y + 0.03);
          vec2 radius = vec2(0.10, 0.17);
          addHalo(accumColor, accumAlpha, v_uv, center, radius, color, 0.82);
        }

        {
          float y = mix(a.y, b.y, t);
          vec3 color = sampleLeftEdge(t);
          vec2 center = vec2(a.x - 0.035, y);
          vec2 radius = vec2(0.15, 0.12);
          addHalo(accumColor, accumAlpha, v_uv, center, radius, color, 0.88);
        }

        {
          float y = mix(a.y, b.y, t);
          vec3 color = sampleRightEdge(t);
          vec2 center = vec2(b.x + 0.035, y);
          vec2 radius = vec2(0.15, 0.12);
          addHalo(accumColor, accumAlpha, v_uv, center, radius, color, 0.88);
        }
      }

      vec2 nearest = clamp(v_uv, a, b);
      float dist = length(v_uv - nearest);
      float distanceFade = exp(-dist * 7.0);
      float edgeDist = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));
      float edgeFade = smoothstep(0.0, 0.09, edgeDist);
      float fade = distanceFade * edgeFade;

      accumAlpha *= fade * u_glowStrength;
      vec3 finalColor = accumColor / max(accumAlpha, 0.0001);
      finalColor = pow(finalColor, vec3(0.92));

      gl_FragColor = vec4(finalColor, min(accumAlpha, 1.0));
    }`,
  )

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
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)

  return {
    gl,
    program,
    positionBuffer,
    texture,
    positionLocation: gl.getAttribLocation(program, 'a_position'),
    videoLocation: gl.getUniformLocation(program, 'u_video'),
    innerRectLocation: gl.getUniformLocation(program, 'u_innerRect'),
    glowStrengthLocation: gl.getUniformLocation(program, 'u_glowStrength'),
    sampleCountLocation: gl.getUniformLocation(program, 'u_sampleCount'),
  }
}

export default function WepglAdaptativoPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<number | null>(null)
  const bundleRef = useRef<WebGlBundle | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [webglSupported, setWebglSupported] = useState(true)
  const [sampleCountInput, setSampleCountInput] = useState('7')
  const [sampleCount, setSampleCount] = useState(7)
  const [showMarkers, setShowMarkers] = useState(false)

  const markers = useMemo(() => buildContourMarkers(sampleCount), [sampleCount])

  useEffect(() => {
    if (!cinematicEnabled) return
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    let bundle = bundleRef.current
    if (!bundle) {
      bundle = createWebGlBundle(canvas)
      bundleRef.current = bundle
      setWebglSupported(Boolean(bundle))
    }
    if (!bundle) return

    let cancelled = false

    const render = () => {
      if (cancelled || document.hidden) return
      const parent = canvas.parentElement
      const width = parent?.clientWidth ?? canvas.clientWidth
      const height = parent?.clientHeight ?? canvas.clientHeight
      if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width
        canvas.height = height
      }

      const { gl, program, positionBuffer, texture, positionLocation, videoLocation, innerRectLocation, glowStrengthLocation, sampleCountLocation } = bundle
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
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
        } catch {}
        if (videoLocation) gl.uniform1i(videoLocation, 0)
        const innerRect = computeInnerRectUv(video, canvas)
        if (innerRectLocation) gl.uniform4f(innerRectLocation, innerRect.left, innerRect.top, innerRect.right, innerRect.bottom)
        if (glowStrengthLocation) gl.uniform1f(glowStrengthLocation, 0.92)
        if (sampleCountLocation) gl.uniform1f(sampleCountLocation, sampleCount)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      }

      if (!video.paused && !video.ended) frameRef.current = requestAnimationFrame(render)
    }

    const restart = () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      frameRef.current = requestAnimationFrame(render)
    }

    restart()
    video.addEventListener('play', restart)
    video.addEventListener('seeked', restart)

    return () => {
      cancelled = true
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      frameRef.current = null
      video.removeEventListener('play', restart)
      video.removeEventListener('seeked', restart)
    }
  }, [cinematicEnabled, sampleCount])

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

  const applySampleCount = () => {
    let next = Number(sampleCountInput)
    if (!Number.isFinite(next)) next = 3
    next = Math.max(1, Math.min(MAX_SHADER_SAMPLES, Math.round(next)))
    if (next % 2 === 0) next += next === MAX_SHADER_SAMPLES ? -1 : 1
    setSampleCount(next)
    setSampleCountInput(String(next))
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl">
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">WebGL Adaptativo</h1>

        <div className="relative overflow-visible w-full transition-all duration-300">
          {cinematicEnabled && webglSupported && <canvas ref={canvasRef} className="pointer-events-none absolute inset-[-10%] z-0 h-[120%] w-[120%]" />}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} src="/videos/video_test_Iluminacion_cinematografica.mp4" className="w-full h-auto" controls={false} playsInline preload="metadata" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onClick={togglePlayPause} />

            {showMarkers && (
              <div className="pointer-events-none absolute inset-0">
                {markers.map((marker) => (
                  <div
                    key={marker.id}
                    className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-cyan-300 shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
                    style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
                  />
                ))}
              </div>
            )}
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
            <label className="text-sm text-zinc-300">Muestras por borde</label>
            <input value={sampleCountInput} onChange={(e) => setSampleCountInput(e.target.value)} className="w-24 rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-center text-white outline-none" inputMode="numeric" />
            <button onClick={applySampleCount} className="rounded-lg bg-white px-4 py-2 text-sm text-black hover:bg-zinc-200">Aplicar</button>
            <span className="text-xs text-zinc-400">Activo: {sampleCount}</span>
          </div>

          <button onClick={() => setShowMarkers((value) => !value)} className={`flex items-center gap-2 px-5 py-2.5 rounded-full transition-colors ${showMarkers ? 'bg-sky-600 hover:bg-sky-500 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>
            Mostrar ubicacion de muestreo: {showMarkers ? 'Si' : 'No'}
          </button>

          <div className="text-center text-sm text-zinc-400 max-w-2xl">
            {webglSupported ? 'Modo pegado WebGL: suma halos elipticos por puntos del contorno. Usa numeros impares entre 1 y 9; 7 suele verse mejor.' : 'Este navegador o dispositivo no expone WebGL para esta demo.'}
          </div>
        </div>
      </div>
    </div>
  )
}






