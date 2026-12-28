'use client'

import { useEffect, useRef, useState } from 'react'
import { config } from '@/lib/config'

interface StreamUrlPlayerProps {
  videoId: number
  backendUrl?: string
}

interface StreamResponse {
  success: boolean
  videoId: number
  title: string
  streamUrl: string
  expiresIn: number
  dashUrl: string | null
  hlsUrl: string | null
}

interface VideoInfo {
  success: boolean
  videoId: number
  title: string
  description: string
  fileSize: number
  fileSizeFormatted: string
  streamUrl: string
  supportsRangeRequests: boolean
  cacheEnabled: boolean
  dashUrl: string
  hlsUrl: string
}

export default function StreamUrlPlayer({ videoId, backendUrl = config.apiBaseUrl }: StreamUrlPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [streamData, setStreamData] = useState<StreamResponse | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Detectar cambios de fullscreen
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!(document.fullscreenElement || 
        (document as any).webkitFullscreenElement || 
        (document as any).mozFullScreenElement || 
        (document as any).msFullscreenElement)
      setIsFullscreen(isCurrentlyFullscreen)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    document.addEventListener('mozfullscreenchange', handleFullscreenChange)
    document.addEventListener('MSFullscreenChange', handleFullscreenChange)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange)
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange)
    }
  }, [])

  useEffect(() => {
    const setupVideo = async () => {
      try {
        setLoading(true)
        setError(null)
        
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('🎬 [STREAMING OPTIMIZADO] Configurando video ID:', videoId)
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        
        // Obtener información del video desde la nueva API optimizada
        const infoResponse = await fetch(`${backendUrl}/api/streaming/video/${videoId}/info`)
        
        if (!infoResponse.ok) {
          throw new Error(`Error ${infoResponse.status}: ${infoResponse.statusText}`)
        }

        const info: VideoInfo = await infoResponse.json()
        
        console.log('📦 Información del video:')
        console.log('   ├─ Título:', info.title)
        console.log('   ├─ Tamaño:', info.fileSizeFormatted)
        console.log('   ├─ Range Requests:', info.supportsRangeRequests ? '✅ Soportado' : '❌ No soportado')
        console.log('   └─ Cache:', info.cacheEnabled ? '✅ Habilitado' : '❌ Deshabilitado')
        
        // URL de streaming optimizada
        const streamUrl = `${backendUrl}/api/streaming/video/${videoId}`
        
        console.log('🔗 URL de streaming:', streamUrl)
        
        // Configurar datos para la UI
        setStreamData({
          success: true,
          videoId: videoId,
          title: info.title,
          streamUrl: streamUrl,
          expiresIn: 0,
          dashUrl: info.dashUrl || '',
          hlsUrl: info.hlsUrl || ''
        })

        setLoading(false)
        
        // Esperar a que el componente se renderice antes de asignar el src
        setTimeout(() => {
          if (videoRef.current) {
            console.log('📹 Asignando src al elemento video')
            videoRef.current.src = streamUrl
            videoRef.current.load()
            console.log('✅ Video.load() llamado - iniciando streaming optimizado')
          } else {
            console.error('❌ videoRef.current es null')
          }
        }, 100)
      } catch (err) {
        console.error('💥 Error al configurar streaming:', err)
        setError(err instanceof Error ? err.message : 'Error desconocido')
        setLoading(false)
      }
    }

    setupVideo()
  }, [videoId, backendUrl])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-purple-600"></div>
        <p className="text-gray-600">Configurando streaming...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
        <p className="font-semibold text-red-800 mb-1">Error al cargar el video</p>
        <p className="text-red-600 text-sm">{error}</p>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative w-full bg-black">
      <video
        ref={videoRef}
        controls
        className="w-full h-auto"
        onError={(e) => {
          const videoElement = e.target as HTMLVideoElement
          console.error('[StreamUrl] Error en video element:', {
            error: e,
            networkState: videoElement.networkState,
            readyState: videoElement.readyState,
            currentSrc: videoElement.currentSrc,
            errorCode: videoElement.error?.code,
            errorMessage: videoElement.error?.message
          })
          setError(`Error al reproducir el video. Código: ${videoElement.error?.code || 'desconocido'}`)
        }}
        onLoadedMetadata={() => {
          console.log('[StreamUrl] ✅ Video metadata cargada correctamente')
        }}
        onLoadStart={() => {
          console.log('[StreamUrl] 🔄 Iniciando carga del video...')
        }}
        onCanPlay={() => {
          console.log('[StreamUrl] ✅ Video listo para reproducir')
        }}
        onPlaying={() => {
          console.log('[StreamUrl] ▶️ Video reproduciéndose')
        }}
      >
        Tu navegador no soporta el elemento de video.
      </video>
      
      {streamData?.title && isFullscreen && (
        <div className="absolute top-4 left-4 bg-black/70 text-white text-base px-4 py-2 rounded shadow-lg pointer-events-none" style={{ zIndex: 10000 }}>
          {streamData.title}
        </div>
      )}
    </div>
  )
}
