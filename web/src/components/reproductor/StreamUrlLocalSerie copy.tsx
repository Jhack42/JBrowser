'use client'

import { useEffect, useRef, useState } from 'react'

interface StreamUrlLocalPlayerProps {
  episodeId: number
  backendUrl?: string
}

interface VideoInfoLocal {
  success: boolean
  episodeId: number
  videoId: number
  seriesId: number
  seriesTitle: string
  seasonNumber: number
  episodeNumber: number
  episodeTitle: string
  description: string
  duration: number
  fileSize: number
  fileSizeFormatted: string
  streamUrl: string
  localPath: string
  supportsRangeRequests: boolean
  cacheEnabled: boolean
  storageType: string
  dashUrl: string
  hlsUrl: string
}

export default function StreamUrlLocalSeriePlayer({ episodeId, backendUrl = 'https://videobakend.jakdev.com' }: StreamUrlLocalPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [videoInfo, setVideoInfo] = useState<VideoInfoLocal | null>(null)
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
        console.log('📺 [STREAMING LOCAL SERIE] Configurando episodio ID:', episodeId)
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        
        // Obtener información del episodio desde la API de streaming local
        const infoResponse = await fetch(`${backendUrl}/api/streaming-local/series/episode/${episodeId}/info`)
        
        if (!infoResponse.ok) {
          throw new Error(`Error ${infoResponse.status}: ${infoResponse.statusText}`)
        }

        const info: VideoInfoLocal = await infoResponse.json()
        
        if (!info.success) {
          throw new Error(info.description || 'Error al obtener información del episodio')
        }
        
        console.log('📦 Información del episodio local:')
        console.log('   ├─ Serie:', info.seriesTitle)
        console.log('   ├─ Temporada:', info.seasonNumber)
        console.log('   ├─ Episodio:', info.episodeNumber, '-', info.episodeTitle)
        console.log('   ├─ Tamaño:', info.fileSizeFormatted)
        console.log('   ├─ Ruta local:', info.localPath)
        console.log('   ├─ Tipo de almacenamiento:', info.storageType)
        console.log('   ├─ Range Requests:', info.supportsRangeRequests ? '✅ Soportado' : '❌ No soportado')
        console.log('   └─ Cache:', info.cacheEnabled ? '✅ Habilitado' : '❌ Deshabilitado')
        
        // URL de streaming local optimizada
        const streamUrl = `${backendUrl}/api/streaming-local/series/episode/${episodeId}`
        
        console.log('🔗 URL de streaming local:', streamUrl)
        
        // Configurar datos para la UI
        setVideoInfo(info)

        setLoading(false)
        
        // Esperar a que el componente se renderice antes de asignar el src
        setTimeout(() => {
          if (videoRef.current) {
            console.log('📹 Asignando src al elemento video (streaming local)')
            videoRef.current.src = streamUrl
            videoRef.current.load()
            console.log('✅ Video.load() llamado - iniciando streaming local optimizado')
          } else {
            console.error('❌ videoRef.current es null')
          }
        }, 100)
      } catch (err) {
        console.error('💥 Error al configurar streaming local:', err)
        setError(err instanceof Error ? err.message : 'Error desconocido')
        setLoading(false)
      }
    }

    setupVideo()
  }, [episodeId, backendUrl])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-green-600"></div>
        <p className="text-gray-600">Configurando streaming desde servidor local...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
        <p className="font-semibold text-red-800 mb-1">Error al cargar el video local</p>
        <p className="text-red-600 text-sm">{error}</p>
        <p className="text-gray-500 text-xs mt-2">
          El video puede no estar almacenado en la carpeta local del servidor.
        </p>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative w-full bg-black" style={{ aspectRatio: '16/9' }}>
      {/* Badge indicando streaming local */}
      <div className="absolute top-2 right-2 bg-green-600/90 text-white text-xs px-3 py-1 rounded-full shadow-lg z-10 flex items-center gap-1">
        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
          <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
        </svg>
        Servidor Local
      </div>

      <video
        ref={videoRef}
        controls
        className="w-full h-full"
        style={{ objectFit: 'contain' }}
        onError={(e) => {
          const videoElement = e.target as HTMLVideoElement
          console.error('[StreamUrlLocal] Error en video element:', {
            error: e,
            networkState: videoElement.networkState,
            readyState: videoElement.readyState,
            currentSrc: videoElement.currentSrc,
            errorCode: videoElement.error?.code,
            errorMessage: videoElement.error?.message
          })
          setError(`Error al reproducir el video local. Código: ${videoElement.error?.code || 'desconocido'}`)
        }}
        onLoadedMetadata={() => {
          console.log('[StreamUrlLocal] ✅ Video metadata cargada correctamente desde servidor local')
        }}
        onLoadStart={() => {
          console.log('[StreamUrlLocal] 🔄 Iniciando carga del video desde servidor local...')
        }}
        onCanPlay={() => {
          console.log('[StreamUrlLocal] ✅ Video local listo para reproducir')
        }}
        onPlaying={() => {
          console.log('[StreamUrlLocal] ▶️ Video local reproduciéndose')
        }}
      >
        Tu navegador no soporta el elemento de video.
      </video>
      
      {videoInfo && isFullscreen && (
        <div className="absolute top-4 left-4 bg-black/70 text-white text-base px-4 py-2 rounded shadow-lg pointer-events-none" style={{ zIndex: 10000 }}>
          {videoInfo.seriesTitle} - T{videoInfo.seasonNumber}E{videoInfo.episodeNumber}
          <div className="text-sm mt-1">{videoInfo.episodeTitle}</div>
          <div className="text-xs text-green-400 mt-1">📁 Servidor Local</div>
        </div>
      )}
      
      {videoInfo && !isFullscreen && (
        <div className="absolute bottom-16 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
          {videoInfo.fileSizeFormatted}
        </div>
      )}
    </div>
  )
}
