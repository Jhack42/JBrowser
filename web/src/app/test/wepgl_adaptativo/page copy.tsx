'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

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

export default function WepglAdaptativoPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<number | null>(null)
  const bundleRef = useRef<WebGlBundle | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)
  const [webglSupported, setWebglSupported] = useState(true)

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
        if (glowStrengthLocation) gl.uniform1f(glowStrengthLocation, 0.92)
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
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">WebGL Adaptativo</h1>

        <div className="relative overflow-visible w-full transition-all duration-300" style={cinematicEnabled ? { background: 'linear-gradient(to bottom, rgba(9,9,9,0.96), rgba(9,9,9,1))' } : undefined}>
          {cinematicEnabled && webglSupported && <canvas ref={canvasRef} className="pointer-events-none absolute inset-[-6%] z-0 h-[112%] w-[112%]" />}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} src="/videos/video_test_Iluminacion_cinematografica.mp4" className="w-full h-auto" controls={false} playsInline preload="metadata" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onClick={togglePlayPause} />
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 items-center">
          <button onClick={togglePlayPause} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-full transition-colors">
            {isPlaying ? <><Pause className="h-5 w-5" />Pausar</> : <><Play className="h-5 w-5 ml-0.5" />Reproducir</>}
          </button>

          <button onClick={() => setCinematicEnabled(!cinematicEnabled)} className={`flex items-center gap-2 px-6 py-3 rounded-full transition-colors ${cinematicEnabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>
            <Sparkles className="h-5 w-5" />Iluminacion Cinematografica: {cinematicEnabled ? 'Activada' : 'Desactivada'}
          </button>

          <div className="text-center text-sm text-zinc-400 max-w-2xl">
            {webglSupported ? 'Esta version usa WebGL para dibujar el halo con GPU.' : 'Este navegador o dispositivo no expone WebGL para esta demo.'}
          </div>
        </div>
      </div>
    </div>
  )
}
