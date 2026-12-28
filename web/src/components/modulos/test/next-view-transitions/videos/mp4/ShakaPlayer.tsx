'use client'

import { useEffect, useRef, useState } from 'react'
import { config, getLocalVideoStreamUrl } from '@/lib/config'

interface ShakaPlayerProps {
  videoSlug: string
  backendUrl?: string
  poster?: string
}

export default function ShakaPlayer({ videoSlug, backendUrl = config.apiBaseUrl, poster }: ShakaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [playerReady, setPlayerReady] = useState(false)

  const getStreamUrl = () => getLocalVideoStreamUrl(videoSlug, backendUrl)

  useEffect(() => {
    let isMounted = true

    const onError = (event: any) => {
      console.error('[SHAKA PLAYER] Error:', event.detail)
      if (!isMounted) return
      setError(`Error de reproducción: ${event.detail?.message || 'desconocido'}`)
    }

    const initPlayer = async () => {
      if (!videoRef.current) return

      try {
        setLoading(true)
        setError(null)

        const shaka = (await import('shaka-player/dist/shaka-player.ui')) as any
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('🎬 [SHAKA PLAYER] Inicializando player con videoSlug:', videoSlug)
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        if (!shaka.Player.isBrowserSupported()) {
          setError('Tu navegador no soporta Shaka Player')
          setLoading(false)
          return
        }

        const player = new shaka.Player(videoRef.current)
        playerRef.current = player
        player.addEventListener('error', onError)

        const streamUrl = getStreamUrl()
        console.log('🔗 Stream URL inicial:', streamUrl)
        await player.load(streamUrl)

        if (!isMounted) return

        setPlayerReady(true)
        setLoading(false)
        console.log('[SHAKA PLAYER] ✅ Video inicial cargado correctamente')
      } catch (err) {
        console.error('[SHAKA PLAYER] Error al inicializar:', err)
        if (!isMounted) return
        setError(err instanceof Error ? err.message : 'Error al inicializar Shaka Player')
        setLoading(false)
      }
    }

    initPlayer()

    return () => {
      isMounted = false
      if (playerRef.current) {
        playerRef.current.destroy()
        playerRef.current = null
      }
    }
  }, [backendUrl])

  useEffect(() => {
    if (!playerRef.current || !playerReady) return

    const loadVideo = async () => {
      try {
        setLoading(true)
        setError(null)

        const streamUrl = getStreamUrl()
        console.log('🔁 [SHAKA PLAYER] Cargando nuevo video:', streamUrl)
        await playerRef.current.load(streamUrl)

        setLoading(false)
        console.log('[SHAKA PLAYER] ✅ Nuevo video cargado correctamente')
      } catch (err) {
        console.error('[SHAKA PLAYER] Error al cargar nuevo video:', err)
        setError(err instanceof Error ? err.message : 'Error al cargar Shaka Player')
        setLoading(false)
      }
    }

    loadVideo()
  }, [videoSlug, backendUrl, playerReady])

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="font-semibold text-red-800 mb-1">Error con Shaka Player</p>
        <p className="text-red-600 text-sm">{error}</p>
      </div>
    )
  }

  return (
    <div className="relative w-full">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-20">
          <div className="flex flex-col items-center gap-2">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500"></div>
            <p className="text-white text-sm">Cargando Shaka Player...</p>
          </div>
        </div>
      )}
      
      <div className="absolute top-2 right-2 bg-purple-600/90 text-white text-xs px-3 py-1 rounded-full shadow-lg z-10 flex items-center gap-1">
        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
        </svg>
        Shaka Player
      </div>
      
      <video
        ref={videoRef}
        controls
        className="w-full h-auto"
        poster={poster}
        onLoadedMetadata={() => {
          console.log('[SHAKA PLAYER] ✅ Metadata cargada')
        }}
        onCanPlay={() => {
          console.log('[SHAKA PLAYER] ✅ Video listo para reproducir')
        }}
      >
        Tu navegador no soporta el elemento de video.
      </video>
    </div>
  )
}

