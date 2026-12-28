'use client'

import { useEffect, useRef, useState } from 'react'
import videojs from 'video.js'
import 'video.js/dist/video-js.css'
import { config, getLocalVideoStreamUrl } from '@/lib/config'

interface VideojsPlayerProps {
  videoSlug: string
  backendUrl?: string
  poster?: string
}

export default function VideojsPlayer({ videoSlug, backendUrl = config.apiBaseUrl, poster }: VideojsPlayerProps) {
  const videoRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!videoRef.current) return

    const streamUrl = getLocalVideoStreamUrl(videoSlug, backendUrl)

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🎬 [VIDEO.JS] Configurando video slug:', videoSlug)
    console.log('🔗 Stream URL:', streamUrl)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    const videoElement = document.createElement('video-js')
    videoElement.classList.add('vjs-big-play-centered')
    videoRef.current.appendChild(videoElement)

    const player = videojs(videoElement, {
      controls: true,
      autoplay: false,
      preload: 'auto',
      fluid: true,
      responsive: true,
      poster: poster,
      sources: [{
        src: streamUrl,
        type: 'video/mp4'
      }],
      controlBar: {
        volumePanel: {
          inline: false
        }
      }
    })

    playerRef.current = player

    player.on('error', () => {
      const error = player.error()
      console.error('[VIDEO.JS] Error:', error)
      setError(`Error al reproducir: ${error?.message || 'desconocido'}`)
    })

    player.on('loadedmetadata', () => {
      console.log('[VIDEO.JS] ✅ Metadata cargada')
    })

    player.on('canplay', () => {
      console.log('[VIDEO.JS] ✅ Video listo para reproducir')
    })

    return () => {
      if (playerRef.current && !playerRef.current.isDisposed()) {
        playerRef.current.dispose()
        playerRef.current = null
      }
    }
  }, [videoSlug, backendUrl, poster])

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="font-semibold text-red-800 mb-1">Error con Video.js</p>
        <p className="text-red-600 text-sm">{error}</p>
      </div>
    )
  }

  return (
    <div className="relative w-full">
      <div className="absolute top-2 right-2 bg-blue-600/90 text-white text-xs px-3 py-1 rounded-full shadow-lg z-10 flex items-center gap-1">
        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
          <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" />
        </svg>
        Video.js
      </div>
      <div ref={videoRef} />
    </div>
  )
}
