'use client'

import { useEffect, useRef, useState } from 'react'
import 'plyr/dist/plyr.css'
import { config, getLocalVideoStreamUrl } from '@/lib/config'

interface PlyrPlayerProps {
  videoSlug: string
  backendUrl?: string
  poster?: string
}

export default function PlyrPlayer({ videoSlug, backendUrl = config.apiBaseUrl, poster }: PlyrPlayerProps) {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [plyrInstance, setPlyrInstance] = useState<any>(null)
  const streamUrl = getLocalVideoStreamUrl(videoSlug, backendUrl)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('🎬 [PLYR] Configurando video slug:', videoSlug)
    console.log('🔗 Stream URL:', streamUrl)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    let plyr: any = null

    const initPlyr = async () => {
      if (!videoRef.current) return

      try {
        // Importar Plyr dinámicamente solo en el cliente
        const Plyr = (await import('plyr')).default

        plyr = new Plyr(videoRef.current, {
          iconUrl: '/plyr.svg',
          controls: [
            'play-large',
            'play',
            'progress',
            'current-time',
            'mute',
            'volume',
            'captions',
            'settings',
            'pip',
            'airplay',
            'fullscreen'
          ],
          settings: ['captions', 'quality', 'speed'],
          speed: {
            selected: 1,
            options: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
          },
          ratio: '16:9',
          storage: { enabled: true, key: 'plyr' },
          keyboard: { focused: true, global: true },
          tooltips: { controls: true, seek: true }
        })

        setPlyrInstance(plyr)
        setLoading(false)
        console.log('[PLYR] ✅ Player inicializado')
      } catch (err) {
        console.error('[PLYR] Error al inicializar:', err)
        setError('Error al cargar Plyr')
        setLoading(false)
      }
    }

    initPlyr()

    return () => {
      if (plyr) {
        plyr.destroy()
      }
    }
  }, [videoSlug, streamUrl])

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="font-semibold text-red-800 mb-1">Error con Plyr</p>
        <p className="text-red-600 text-sm">{error}</p>
      </div>
    )
  }

  return (
    <div className="relative w-full">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-[9999]">
          <div className="flex flex-col items-center gap-2">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
            <p className="text-white text-sm">Cargando Plyr...</p>
          </div>
        </div>
      )}
      
      {!plyrInstance && !loading && (
        <div className="absolute top-2 right-2 bg-orange-600/90 text-white text-xs px-3 py-1 rounded-full shadow-lg z-10 flex items-center gap-1">
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" />
          </svg>
          Plyr
        </div>
      )}
      
      <video
        ref={videoRef}
        className="w-full"
        poster={poster}
        controls
        playsInline
        onLoadedMetadata={() => {
          console.log('[PLYR] ✅ Metadata cargada')
        }}
        onError={(e) => {
          console.error('[PLYR] Error:', e)
          setError('Error al reproducir el video')
        }}
        onCanPlay={() => {
          console.log('[PLYR] ✅ Video listo para reproducir')
        }}
      >
        <source src={streamUrl} type="video/mp4" />
      </video>
    </div>
  )
}
