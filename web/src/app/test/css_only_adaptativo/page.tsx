'use client'

import { useState } from 'react'
import { Pause, Play, Sparkles } from 'lucide-react'

export default function CssOnlyAdaptativoPage() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [cinematicEnabled, setCinematicEnabled] = useState(true)

  const togglePlayPause = async () => {
    const video = document.querySelector('video')
    if (!(video instanceof HTMLVideoElement)) return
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
        <h1 className="text-3xl font-bold text-center mb-8 text-foreground">CSS Only Adaptativo</h1>

        <div className="relative overflow-visible w-full transition-all duration-300" style={cinematicEnabled ? { background: 'linear-gradient(to bottom, rgba(9,9,9,0.96), rgba(9,9,9,1))' } : undefined}>
          {cinematicEnabled && (
            <div className="pointer-events-none absolute inset-[-8%] z-0 overflow-visible">
              <div className="absolute left-[6%] top-[-10%] h-[28%] w-[88%] blur-[88px] opacity-80 mix-blend-screen" style={{ background: 'linear-gradient(to right, rgba(116,159,255,0.28) 0%, rgba(116,159,255,0.6) 50%, rgba(116,159,255,0.28) 100%)' }} />
              <div className="absolute left-[6%] bottom-[-10%] h-[28%] w-[88%] blur-[88px] opacity-74 mix-blend-screen" style={{ background: 'linear-gradient(to right, rgba(125,90,255,0.22) 0%, rgba(125,90,255,0.46) 50%, rgba(125,90,255,0.22) 100%)' }} />
              <div className="absolute left-[-8%] top-[6%] h-[88%] w-[28%] blur-[92px] opacity-76 mix-blend-screen" style={{ background: 'linear-gradient(to bottom, rgba(80,205,170,0.16) 0%, rgba(80,205,170,0.42) 50%, rgba(80,205,170,0.16) 100%)' }} />
              <div className="absolute right-[-8%] top-[6%] h-[88%] w-[28%] blur-[92px] opacity-76 mix-blend-screen" style={{ background: 'linear-gradient(to bottom, rgba(255,120,95,0.18) 0%, rgba(255,120,95,0.45) 50%, rgba(255,120,95,0.18) 100%)' }} />
            </div>
          )}

          <div className="relative z-10 w-full bg-black rounded-xl overflow-hidden">
            <video src="/videos/video_test_Iluminacion_cinematografica.mp4" className="w-full h-auto" controls={false} playsInline preload="metadata" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onClick={togglePlayPause} />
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
            Esta version usa solo compositing y blur del navegador. Es la mas ligera y no lee pixeles reales del video.
          </div>
        </div>
      </div>
    </div>
  )
}
